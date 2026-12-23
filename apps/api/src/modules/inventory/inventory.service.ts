import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SellerTenantContext } from '@buildmate/shared-types';
import { createStockTransferSchema, stockAdjustSchema, z } from '@buildmate/validation';
import type { Prisma } from '../../generated/prisma/client.js';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

interface LockedBalanceRow {
  id: string;
  seller_id: string;
  warehouse_id: string;
  variant_id: string;
  on_hand_qty: string;
  reserved_qty: string;
  damaged_qty: string;
  avg_unit_cost: string;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Acquires a PostgreSQL FOR UPDATE row lock on an InventoryBalance row.
   * Callers performing multi-item operations MUST sort (warehouseId, variantId) first to prevent deadlocks.
   */
  async lockBalanceForTx(
    tx: Prisma.TransactionClient,
    warehouseId: string,
    variantId: string,
  ): Promise<LockedBalanceRow | null> {
    const rows = await tx.$queryRaw<LockedBalanceRow[]>`
      SELECT id, seller_id, warehouse_id, variant_id,
             on_hand_qty::text, reserved_qty::text, damaged_qty::text, avg_unit_cost::text
      FROM inventory_balances
      WHERE warehouse_id = ${warehouseId}::uuid AND variant_id = ${variantId}::uuid
      FOR UPDATE
    `;
    return rows[0] ?? null;
  }

  async ensureAndAdjustForTx(
    tx: Prisma.TransactionClient,
    params: {
      sellerId: string;
      warehouseId: string;
      variantId: string;
      movementType: 'OPENING_STOCK' | 'PURCHASE_RECEIPT' | 'ADJUSTMENT' | 'DAMAGE' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'POS_RETURN' | 'ONLINE_RETURN';
      qtyDeltaBase: string;
      unitCost?: string;
      reorderPoint?: string;
      referenceType: string;
      referenceId: string;
      actorId?: string;
      notes?: string;
    },
  ) {
    const existing = await tx.inventoryBalance.findUnique({
      where: {
        warehouseId_variantId: { warehouseId: params.warehouseId, variantId: params.variantId },
      },
    });
    if (!existing) {
      await tx.inventoryBalance.create({
        data: {
          sellerId: params.sellerId,
          warehouseId: params.warehouseId,
          variantId: params.variantId,
          onHandQty: '0',
          reservedQty: '0',
          damagedQty: '0',
          reorderPoint: params.reorderPoint ?? '0',
          avgUnitCost: params.unitCost ?? '0',
        },
      });
    }

    const locked = await this.lockBalanceForTx(tx, params.warehouseId, params.variantId);
    if (!locked) {
      throw new Error('Failed to lock newly created inventory balance');
    }

    const onHand = d(locked.on_hand_qty);
    const reserved = d(locked.reserved_qty);
    const damaged = d(locked.damaged_qty);
    const delta = d(params.qtyDeltaBase);

    let nextOnHand = onHand;
    let nextDamaged = damaged;
    let nextAvgCost = d(locked.avg_unit_cost);

    if (params.movementType === 'DAMAGE') {
      const dmgQty = delta.abs();
      if (onHand.minus(reserved).minus(damaged).lt(dmgQty)) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: 'Not enough available stock to mark as damaged.',
        });
      }
      nextDamaged = damaged.plus(dmgQty);
    } else {
      nextOnHand = onHand.plus(delta);
      if (nextOnHand.lt(reserved.plus(damaged))) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: 'Stock adjustment would fall below reserved + damaged quantities.',
        });
      }
      if (
        (params.movementType === 'PURCHASE_RECEIPT' || params.movementType === 'OPENING_STOCK') &&
        delta.gt(0) &&
        params.unitCost !== undefined
      ) {
        const incomingCost = d(params.unitCost);
        const totalValue = onHand.times(nextAvgCost).plus(delta.times(incomingCost));
        nextAvgCost = nextOnHand.gt(0) ? totalValue.div(nextOnHand) : incomingCost;
      }
    }

    const updated = await tx.inventoryBalance.update({
      where: { id: locked.id },
      data: {
        onHandQty: toDbDecimalString(nextOnHand),
        damagedQty: toDbDecimalString(nextDamaged),
        avgUnitCost: toDbDecimalString(nextAvgCost),
        ...(params.reorderPoint !== undefined ? { reorderPoint: toDbDecimalString(params.reorderPoint) } : {}),
        version: { increment: 1 },
      },
    });

    await tx.stockMovement.create({
      data: {
        sellerId: params.sellerId,
        warehouseId: params.warehouseId,
        variantId: params.variantId,
        movementType: params.movementType,
        qtyDeltaBase: toDbDecimalString(params.movementType === 'DAMAGE' ? delta.abs().negated() : delta),
        balanceAfterBase: toDbDecimalString(nextOnHand.minus(nextDamaged)),
        unitCost: params.unitCost ? toDbDecimalString(params.unitCost) : null,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        actorId: params.actorId ?? null,
        notes: params.notes ?? null,
      },
    });

    return updated;
  }

  /**
   * Reserves stock inside a checkout transaction. Zero overselling guaranteed via FOR UPDATE.
   */
  async reserveStockForTx(
    tx: Prisma.TransactionClient,
    params: {
      sellerId: string;
      warehouseId: string;
      variantId: string;
      qtyBase: string;
      referenceType: string;
      referenceId: string;
      expiresAt?: Date;
      actorId?: string;
    },
  ) {
    const locked = await this.lockBalanceForTx(tx, params.warehouseId, params.variantId);
    const reqQty = d(params.qtyBase);
    if (!locked) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: 'Requested product is out of stock in the selected warehouse.',
      });
    }

    const onHand = d(locked.on_hand_qty);
    const reserved = d(locked.reserved_qty);
    const damaged = d(locked.damaged_qty);
    const available = onHand.minus(reserved).minus(damaged);

    if (available.lt(reqQty)) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Insufficient stock. Available: ${available.toFixed(4)}, requested: ${reqQty.toFixed(4)}.`,
        details: [{ variantId: params.variantId, availableQty: available.toFixed(4), requestedQty: reqQty.toFixed(4) }],
      });
    }

    const nextReserved = reserved.plus(reqQty);
    await tx.inventoryBalance.update({
      where: { id: locked.id },
      data: {
        reservedQty: toDbDecimalString(nextReserved),
        version: { increment: 1 },
      },
    });

    const reservation = await tx.stockReservation.create({
      data: {
        sellerId: params.sellerId,
        inventoryBalanceId: locked.id,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        qtyBase: toDbDecimalString(reqQty),
        status: 'ACTIVE',
        expiresAt: params.expiresAt ?? null,
      },
    });

    await tx.stockMovement.create({
      data: {
        sellerId: params.sellerId,
        warehouseId: params.warehouseId,
        variantId: params.variantId,
        movementType: 'ONLINE_RESERVATION',
        qtyDeltaBase: toDbDecimalString(reqQty.negated()),
        balanceAfterBase: toDbDecimalString(onHand.minus(nextReserved).minus(damaged)),
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        actorId: params.actorId ?? null,
      },
    });

    return reservation;
  }

  /**
   * Direct physical POS sale deduction against the exact same InventoryBalance row as online offers.
   */
  async deductPosSaleForTx(
    tx: Prisma.TransactionClient,
    params: {
      sellerId: string;
      warehouseId: string;
      variantId: string;
      qtyBase: string;
      referenceId: string;
      actorId: string;
    },
  ): Promise<{ unitCost: string }> {
    const locked = await this.lockBalanceForTx(tx, params.warehouseId, params.variantId);
    const reqQty = d(params.qtyBase);
    if (!locked) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: 'Product has no inventory balance in this branch warehouse.',
      });
    }

    const onHand = d(locked.on_hand_qty);
    const reserved = d(locked.reserved_qty);
    const damaged = d(locked.damaged_qty);
    const available = onHand.minus(reserved).minus(damaged);

    if (available.lt(reqQty)) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Insufficient stock for POS sale. Available: ${available.toFixed(4)}, requested: ${reqQty.toFixed(4)}.`,
      });
    }

    const nextOnHand = onHand.minus(reqQty);
    await tx.inventoryBalance.update({
      where: { id: locked.id },
      data: { onHandQty: toDbDecimalString(nextOnHand), version: { increment: 1 } },
    });

    await tx.stockMovement.create({
      data: {
        sellerId: params.sellerId,
        warehouseId: params.warehouseId,
        variantId: params.variantId,
        movementType: 'POS_SALE',
        qtyDeltaBase: toDbDecimalString(reqQty.negated()),
        balanceAfterBase: toDbDecimalString(nextOnHand.minus(reserved).minus(damaged)),
        unitCost: locked.avg_unit_cost,
        referenceType: 'POS_SALE',
        referenceId: params.referenceId,
        actorId: params.actorId,
      },
    });

    return { unitCost: locked.avg_unit_cost };
  }

  async releaseReservationsForOrderTx(
    tx: Prisma.TransactionClient,
    sellerOrderId: string,
    actorId?: string,
  ) {
    const reservations = await tx.stockReservation.findMany({
      where: { referenceType: 'SELLER_ORDER', referenceId: sellerOrderId, status: 'ACTIVE' },
      include: { inventoryBalance: true },
    });
    for (const res of reservations) {
      const locked = await this.lockBalanceForTx(
        tx,
        res.inventoryBalance.warehouseId,
        res.inventoryBalance.variantId,
      );
      if (!locked) continue;
      const qty = d(res.qtyBase);
      const nextReserved = d(locked.reserved_qty).minus(qty);
      await tx.inventoryBalance.update({
        where: { id: locked.id },
        data: {
          reservedQty: toDbDecimalString(nextReserved.lt(0) ? 0 : nextReserved),
          version: { increment: 1 },
        },
      });
      await tx.stockReservation.update({ where: { id: res.id }, data: { status: 'RELEASED' } });
      await tx.stockMovement.create({
        data: {
          sellerId: res.sellerId,
          warehouseId: locked.warehouse_id,
          variantId: locked.variant_id,
          movementType: 'ONLINE_RELEASE',
          qtyDeltaBase: toDbDecimalString(qty),
          balanceAfterBase: toDbDecimalString(
            d(locked.on_hand_qty).minus(nextReserved.lt(0) ? 0 : nextReserved).minus(d(locked.damaged_qty)),
          ),
          referenceType: 'SELLER_ORDER',
          referenceId: sellerOrderId,
          actorId: actorId ?? null,
        },
      });
    }
  }

  async adjustStock(
    tenant: SellerTenantContext,
    input: z.infer<typeof stockAdjustSchema>,
    requestId?: string,
  ) {
    const warehouse = await this.prisma.warehouse.findFirst({
      where: { id: input.warehouseId, sellerId: tenant.sellerId, deletedAt: null },
    });
    if (!warehouse) {
      throw new NotFoundException({ code: 'WAREHOUSE_NOT_FOUND', message: 'Warehouse not found.' });
    }

    const updated = await this.prisma.$transaction((tx) =>
      this.ensureAndAdjustForTx(tx, {
        sellerId: tenant.sellerId,
        warehouseId: input.warehouseId,
        variantId: input.variantId,
        movementType: input.movementType,
        qtyDeltaBase: input.qtyDeltaBase,
        unitCost: input.unitCost,
        reorderPoint: input.reorderPoint,
        referenceType: 'MANUAL_ADJUSTMENT',
        referenceId: requestId ?? generateDocCode('ADJ'),
        actorId: tenant.userId,
        notes: input.notes,
      }),
    );

    await this.auditService.record({
      actorId: tenant.userId,
      actorRole: tenant.roleCode,
      tenantId: tenant.sellerId,
      action: 'inventory.stock_adjusted',
      entityType: 'InventoryBalance',
      entityId: updated.id,
      afterJson: input,
      requestId,
    });
    return updated;
  }

  async listBalances(tenant: SellerTenantContext, warehouseId?: string) {
    const rows = await this.prisma.inventoryBalance.findMany({
      where: {
        sellerId: tenant.sellerId,
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, code: true, name: true } },
        variant: {
          select: {
            id: true,
            variantCode: true,
            title: true,
            barcode: true,
            masterProduct: { select: { id: true, name: true, baseUnitCode: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.map((row) => ({
      ...row,
      availableQty: toDbDecimalString(
        d(row.onHandQty).minus(d(row.reservedQty)).minus(d(row.damagedQty)),
      ),
      valuation: toDbDecimalString(d(row.onHandQty).times(d(row.avgUnitCost))),
      isLowStock: d(row.onHandQty)
        .minus(d(row.reservedQty))
        .minus(d(row.damagedQty))
        .lte(d(row.reorderPoint)),
    }));
  }

  listMovements(tenant: SellerTenantContext, variantId?: string) {
    return this.prisma.stockMovement.findMany({
      where: {
        sellerId: tenant.sellerId,
        ...(variantId ? { variantId } : {}),
      },
      include: {
        warehouse: { select: { code: true, name: true } },
        variant: { select: { variantCode: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createTransfer(
    tenant: SellerTenantContext,
    input: z.infer<typeof createStockTransferSchema>,
  ) {
    if (input.sourceWarehouseId === input.destWarehouseId) {
      throw new BadRequestException({
        code: 'SAME_WAREHOUSE',
        message: 'Source and destination warehouses must be different.',
      });
    }
    const count = await this.prisma.warehouse.count({
      where: {
        id: { in: [input.sourceWarehouseId, input.destWarehouseId] },
        sellerId: tenant.sellerId,
        deletedAt: null,
      },
    });
    if (count !== 2) {
      throw new NotFoundException({ code: 'WAREHOUSE_NOT_FOUND', message: 'Warehouse not found.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.create({
        data: {
          transferNumber: generateDocCode('TRF'),
          sellerId: tenant.sellerId,
          sourceWarehouseId: input.sourceWarehouseId,
          destWarehouseId: input.destWarehouseId,
          status: 'IN_TRANSIT',
          dispatchedAt: new Date(),
          notes: input.notes ?? null,
          items: {
            create: input.items.map((item) => ({
              variantId: item.variantId,
              qtyBase: item.qtyBase,
            })),
          },
        },
        include: { items: true },
      });

      const sortedItems = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const item of sortedItems) {
        await this.ensureAndAdjustForTx(tx, {
          sellerId: tenant.sellerId,
          warehouseId: input.sourceWarehouseId,
          variantId: item.variantId,
          movementType: 'TRANSFER_OUT',
          qtyDeltaBase: toDbDecimalString(d(item.qtyBase).negated()),
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          actorId: tenant.userId,
        });
      }
      return transfer;
    });
  }

  async receiveTransfer(tenant: SellerTenantContext, transferId: string) {
    const transfer = await this.prisma.stockTransfer.findFirst({
      where: { id: transferId, sellerId: tenant.sellerId },
      include: { items: true },
    });
    if (!transfer) {
      throw new NotFoundException({ code: 'TRANSFER_NOT_FOUND', message: 'Transfer not found.' });
    }
    if (transfer.status !== 'IN_TRANSIT') {
      throw new BadRequestException({
        code: 'INVALID_TRANSFER_STATUS',
        message: 'Only IN_TRANSIT transfers can be received.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      for (const item of [...transfer.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
        await this.ensureAndAdjustForTx(tx, {
          sellerId: tenant.sellerId,
          warehouseId: transfer.destWarehouseId,
          variantId: item.variantId,
          movementType: 'TRANSFER_IN',
          qtyDeltaBase: item.qtyBase.toString(),
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          actorId: tenant.userId,
        });
      }
      return tx.stockTransfer.update({
        where: { id: transferId },
        data: { status: 'RECEIVED', receivedAt: new Date() },
        include: { items: true },
      });
    });
  }
}
