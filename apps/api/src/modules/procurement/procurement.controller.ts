import { Body, Controller, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import type { SellerTenantContext } from '@buildmate/shared-types';
import { positiveDecimalStringSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { InventoryService } from '../inventory/inventory.service.js';

const createPoSchema = z
  .object({
    supplierId: uuidSchema,
    notes: z.string().trim().max(1000).optional(),
    items: z
      .array(
        z.object({
          variantId: uuidSchema,
          qtyBase: positiveDecimalStringSchema,
          unitCost: positiveDecimalStringSchema,
        }),
      )
      .min(1),
  })
  .strict();

const createGrnSchema = z
  .object({
    warehouseId: uuidSchema,
    notes: z.string().trim().max(1000).optional(),
    items: z
      .array(
        z.object({
          variantId: uuidSchema,
          acceptedQtyBase: positiveDecimalStringSchema,
          rejectedQtyBase: z.string().default('0'),
          unitCost: positiveDecimalStringSchema,
        }),
      )
      .min(1),
  })
  .strict();

@Controller('seller/procurement')
@RequireSellerTenant()
export class ProcurementController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
  ) {}

  @Post('purchase-orders')
  @RequirePermissions('procurement:po:manage')
  async createPo(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createPoSchema)) body: z.infer<typeof createPoSchema>,
  ) {
    const subtotal = body.items.reduce(
      (acc, i) => acc.plus(d(i.qtyBase).times(d(i.unitCost))),
      d(0),
    );
    return this.prisma.purchaseOrder.create({
      data: {
        poNumber: generateDocCode('PO'),
        sellerId: tenant.sellerId,
        supplierId: body.supplierId,
        currencyCode: 'NPR',
        subtotal: toDbDecimalString(subtotal),
        taxTotal: '0.0000',
        grandTotal: toDbDecimalString(subtotal),
        status: 'ISSUED',
        notes: body.notes ?? null,
        items: {
          create: body.items.map((i) => ({
            variantId: i.variantId,
            orderedQtyBase: toDbDecimalString(i.qtyBase),
            unitCost: toDbDecimalString(i.unitCost),
            lineTotal: toDbDecimalString(d(i.qtyBase).times(d(i.unitCost))),
          })),
        },
      },
      include: { items: true },
    });
  }

  @Get('purchase-orders')
  @RequirePermissions('procurement:po:manage')
  listPos(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.prisma.purchaseOrder.findMany({
      where: { sellerId: tenant.sellerId },
      include: {
        items: true,
        supplier: { select: { supplierCode: true, organization: { select: { legalName: true } } } },
        goodsReceipts: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('purchase-orders/:poId/grn')
  @RequirePermissions('procurement:grn:receive')
  async receiveGoods(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('poId', new ZodValidationPipe(uuidSchema)) poId: string,
    @Body(new ZodValidationPipe(createGrnSchema)) body: z.infer<typeof createGrnSchema>,
    @Req() _req: AuthenticatedRequest,
  ) {
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id: poId, sellerId: tenant.sellerId },
      include: { items: true },
    });
    if (!po) {
      throw new NotFoundException({ code: 'PO_NOT_FOUND', message: 'Purchase order not found.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const grn = await tx.goodsReceipt.create({
        data: {
          grnNumber: generateDocCode('GRN'),
          purchaseOrderId: po.id,
          sellerId: tenant.sellerId,
          warehouseId: body.warehouseId,
          receivedById: tenant.userId,
          notes: body.notes ?? null,
          items: {
            create: body.items.map((i) => ({
              variantId: i.variantId,
              acceptedQtyBase: toDbDecimalString(i.acceptedQtyBase),
              rejectedQtyBase: toDbDecimalString(i.rejectedQtyBase),
              unitCost: toDbDecimalString(i.unitCost),
            })),
          },
        },
        include: { items: true },
      });

      for (const item of [...body.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
        await this.inventoryService.ensureAndAdjustForTx(tx, {
          sellerId: tenant.sellerId,
          warehouseId: body.warehouseId,
          variantId: item.variantId,
          movementType: 'PURCHASE_RECEIPT',
          qtyDeltaBase: toDbDecimalString(item.acceptedQtyBase),
          unitCost: toDbDecimalString(item.unitCost),
          referenceType: 'GRN',
          referenceId: grn.id,
          actorId: tenant.userId,
        });

        const poItem = po.items.find((pi) => pi.variantId === item.variantId);
        if (poItem) {
          await tx.purchaseOrderItem.update({
            where: { id: poItem.id },
            data: { receivedQtyBase: { increment: toDbDecimalString(item.acceptedQtyBase) } },
          });
        }
      }

      const refreshedItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: po.id } });
      const allReceived = refreshedItems.every((i) => d(i.receivedQtyBase).gte(d(i.orderedQtyBase)));
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: allReceived ? 'COMPLETED' : 'PARTIALLY_RECEIVED' },
      });

      return grn;
    });
  }
}
