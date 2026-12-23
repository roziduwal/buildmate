import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  AWAITING_DELIVERY_QUOTE: ['PENDING', 'CANCELLED'],
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['READY_FOR_DISPATCH', 'CANCELLED'],
  READY_FOR_DISPATCH: ['SHIPPED', 'DELIVERED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: ['COMPLETED', 'RETURN_REQUESTED'],
  RETURN_REQUESTED: ['RETURNED', 'COMPLETED'],
  RETURNED: ['REFUNDED'],
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
  ) {}

  listCustomerPurchases(userId: string) {
    return this.prisma.purchase.findMany({
      where: { customerId: userId },
      include: {
        sellerOrders: {
          include: {
            items: true,
            seller: { select: { sellerCode: true, store: { select: { name: true, slug: true } } } },
            shipments: true,
            statusHistory: { orderBy: { createdAt: 'desc' } },
          },
        },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Strictly isolated seller view: NEVER exposes sibling SellerOrders or parent Purchase totals.
   */
  listSellerOrders(tenant: SellerTenantContext) {
    return this.prisma.sellerOrder.findMany({
      where: { sellerId: tenant.sellerId },
      include: {
        items: true,
        shipments: true,
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSellerOrderById(tenant: SellerTenantContext, orderId: string) {
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: orderId, sellerId: tenant.sellerId },
      include: {
        items: true,
        shipments: { include: { events: { orderBy: { createdAt: 'desc' } } } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!order) {
      // Return 404 on missing or another seller's order (anti-IDOR enumeration defense).
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    return order;
  }

  async transitionSellerOrder(
    tenant: SellerTenantContext,
    orderId: string,
    toStatus: string,
    reason?: string,
    requestId?: string,
  ) {
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: orderId, sellerId: tenant.sellerId },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new BadRequestException({
        code: 'INVALID_ORDER_TRANSITION',
        message: `Cannot transition order from ${order.status} to ${toStatus}.`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      if (toStatus === 'REJECTED' || toStatus === 'CANCELLED') {
        await this.inventoryService.releaseReservationsForOrderTx(tx, order.id, tenant.userId);
      }

      const now = new Date();
      const updated = await tx.sellerOrder.update({
        where: { id: order.id },
        data: {
          status: toStatus as never,
          ...(toStatus === 'DELIVERED'
            ? {
                deliveredAt: now,
                returnWindowEndsAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
              }
            : {}),
          ...(toStatus === 'COMPLETED' ? { completedAt: now } : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          sellerOrderId: order.id,
          fromStatus: order.status,
          toStatus: toStatus as never,
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          reason: reason ?? null,
        },
      });

      // On DELIVERED, credit pendingClearing on seller wallet.
      if (toStatus === 'DELIVERED') {
        const wallet = await tx.sellerWallet.upsert({
          where: { sellerId: tenant.sellerId },
          update: {
            pendingClearing: { increment: order.sellerNetAmount },
            version: { increment: 1 },
          },
          create: {
            sellerId: tenant.sellerId,
            currencyCode: order.currencyCode,
            pendingClearing: order.sellerNetAmount,
          },
        });
        await tx.sellerLedgerEntry.create({
          data: {
            sellerId: tenant.sellerId,
            walletId: wallet.id,
            entryType: 'ORDER_DELIVERED_PENDING',
            bucket: 'PENDING_CLEARING',
            amountDelta: order.sellerNetAmount,
            referenceType: 'SELLER_ORDER',
            referenceId: order.id,
          },
        });
      }

      // On COMPLETED, release earnings from pendingClearing -> availableBalance.
      if (toStatus === 'COMPLETED') {
        const wallet = await tx.sellerWallet.findUnique({ where: { sellerId: tenant.sellerId } });
        if (wallet && d(wallet.pendingClearing).gte(d(order.sellerNetAmount))) {
          await tx.sellerWallet.update({
            where: { id: wallet.id },
            data: {
              pendingClearing: toDbDecimalString(d(wallet.pendingClearing).minus(d(order.sellerNetAmount))),
              availableBalance: toDbDecimalString(d(wallet.availableBalance).plus(d(order.sellerNetAmount))),
              version: { increment: 1 },
            },
          });
          await tx.sellerLedgerEntry.createMany({
            data: [
              {
                sellerId: tenant.sellerId,
                walletId: wallet.id,
                entryType: 'CLEARING_RELEASE_OUT',
                bucket: 'PENDING_CLEARING',
                amountDelta: toDbDecimalString(d(order.sellerNetAmount).negated()),
                referenceType: 'SELLER_ORDER',
                referenceId: order.id,
              },
              {
                sellerId: tenant.sellerId,
                walletId: wallet.id,
                entryType: 'CLEARING_RELEASE_IN',
                bucket: 'AVAILABLE',
                amountDelta: order.sellerNetAmount,
                referenceType: 'SELLER_ORDER',
                referenceId: order.id,
              },
            ],
          });
        }
      }

      await this.auditService.record(
        {
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          tenantId: tenant.sellerId,
          action: 'order.status_transitioned',
          entityType: 'SellerOrder',
          entityId: order.id,
          beforeJson: { status: order.status },
          afterJson: { status: toStatus, reason: reason ?? null },
          requestId,
        },
        tx,
      );

      return updated;
    });
  }

  async createShipment(
    tenant: SellerTenantContext,
    orderId: string,
    payload: { driverName?: string; driverPhone?: string; vehicleInfo?: string },
  ) {
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: orderId, sellerId: tenant.sellerId },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    return this.prisma.shipment.create({
      data: {
        sellerOrderId: orderId,
        trackingNumber: generateDocCode('TRK'),
        driverName: payload.driverName ?? null,
        driverPhone: payload.driverPhone ?? null,
        vehicleInfo: payload.vehicleInfo ?? null,
        status: 'PREPARING',
        events: {
          create: { status: 'PREPARING', notes: 'Shipment created by seller.' },
        },
      },
      include: { events: true },
    });
  }

  async customerCancelOrder(user: AuthenticatedUserSummary, sellerOrderId: string, reason?: string) {
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: sellerOrderId, purchase: { customerId: user.id } },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    if (!['PENDING', 'AWAITING_DELIVERY_QUOTE'].includes(order.status)) {
      throw new BadRequestException({
        code: 'CANNOT_CANCEL',
        message: 'Order can no longer be cancelled after confirmation.',
      });
    }
    return this.prisma.$transaction(async (tx) => {
      await this.inventoryService.releaseReservationsForOrderTx(tx, order.id, user.id);
      const updated = await tx.sellerOrder.update({
        where: { id: order.id },
        data: { status: 'CANCELLED' },
      });
      await tx.orderStatusHistory.create({
        data: {
          sellerOrderId: order.id,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          actorId: user.id,
          actorRole: user.roles[0] ?? 'CUSTOMER',
          reason: reason ?? 'Cancelled by customer.',
        },
      });
      return updated;
    });
  }
}
