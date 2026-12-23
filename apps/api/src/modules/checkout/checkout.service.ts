import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { checkoutSchema, z } from '@buildmate/validation';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CommissionsService } from '../commissions/commissions.service.js';
import { InventoryService } from '../inventory/inventory.service.js';

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly commissionsService: CommissionsService,
    private readonly auditService: AuditService,
  ) {}

  async executeCheckout(
    user: AuthenticatedUserSummary,
    input: z.infer<typeof checkoutSchema>,
    idempotencyKey?: string,
    requestId?: string,
  ) {
    if (idempotencyKey) {
      const existingPurchase = await this.prisma.purchase.findUnique({
        where: { idempotencyKey },
        include: { sellerOrders: { include: { items: true } }, payments: true },
      });
      if (existingPurchase && existingPurchase.customerId === user.id) {
        return existingPurchase;
      }
    }

    const cart = await this.prisma.cart.findFirst({
      where: { userId: user.id },
      include: {
        items: {
          include: {
            offer: {
              include: {
                seller: { include: { organization: true, store: true } },
                masterProduct: true,
                variant: true,
                priceTiers: { orderBy: { minQty: 'asc' } },
                allocations: { where: { isEnabled: true }, orderBy: { priority: 'asc' } },
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException({ code: 'CART_EMPTY', message: 'Your shopping cart is empty.' });
    }

    // Group cart items by sellerId; each seller becomes an isolated SellerOrder.
    const bySeller = new Map<string, typeof cart.items>();
    for (const item of cart.items) {
      if (item.offer.status !== 'ACTIVE' || item.offer.seller.status !== 'APPROVED') {
        throw new BadRequestException({
          code: 'OFFER_UNAVAILABLE',
          message: `Offer ${item.offer.sellerSku} is no longer available.`,
        });
      }
      const list = bySeller.get(item.offer.sellerId) ?? [];
      list.push(item);
      bySeller.set(item.offer.sellerId, list);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // Resolve target warehouse per line item and sort to guarantee deadlock-free lock ordering.
      const resolvedLines: Array<{
        item: (typeof cart.items)[number];
        warehouseId: string;
        qtyBase: string;
        unitPrice: ReturnType<typeof d>;
        lineSubtotal: ReturnType<typeof d>;
        lineTax: ReturnType<typeof d>;
      }> = [];

      for (const item of cart.items) {
        const defaultWh =
          item.offer.allocations[0]?.warehouseId ??
          (
            await tx.warehouse.findFirst({
              where: { sellerId: item.offer.sellerId, isSellableOnline: true, deletedAt: null },
              orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
              select: { id: true },
            })
          )?.id;

        if (!defaultWh) {
          throw new BadRequestException({
            code: 'NO_WAREHOUSE_CONFIGURED',
            message: `Seller ${item.offer.seller.sellerCode} has no sellable warehouse configured.`,
          });
        }

        const qtySelling = d(item.qtySellingUnit);
        if (qtySelling.lt(d(item.offer.moq))) {
          throw new BadRequestException({
            code: 'BELOW_MOQ',
            message: `Item ${item.offer.sellerSku} requires minimum qty ${item.offer.moq.toString()}.`,
          });
        }
        const qtyBase = qtySelling.times(d(item.offer.conversionFactorToBase));

        // Server-authoritative unit price + tier pricing (never trust client prices!)
        let unitPrice = d(item.offer.unitPrice);
        for (const tier of item.offer.priceTiers) {
          if (qtySelling.gte(d(tier.minQty)) && (!tier.maxQty || qtySelling.lte(d(tier.maxQty)))) {
            unitPrice = d(tier.unitPrice);
          }
        }
        const lineSubtotal = unitPrice.times(qtySelling);
        const isVat = item.offer.seller.organization.taxRegistrationType === 'VAT_REGISTERED';
        const lineTax = isVat ? lineSubtotal.times(d('0.13')) : d(0);

        resolvedLines.push({
          item,
          warehouseId: defaultWh,
          qtyBase: toDbDecimalString(qtyBase),
          unitPrice,
          lineSubtotal,
          lineTax,
        });
      }

      let purchaseSubtotal = d(0);
      let purchaseTax = d(0);
      let purchaseDelivery = d(0);

      for (const line of resolvedLines) {
        purchaseSubtotal = purchaseSubtotal.plus(line.lineSubtotal);
        purchaseTax = purchaseTax.plus(line.lineTax);
      }

      const purchase = await tx.purchase.create({
        data: {
          purchaseNumber: generateDocCode('PUR'),
          customerId: user.id,
          currencyCode: 'NPR',
          itemsSubtotal: toDbDecimalString(purchaseSubtotal),
          deliveryTotal: '0.0000',
          taxTotal: toDbDecimalString(purchaseTax),
          discountTotal: '0.0000',
          grandTotal: toDbDecimalString(purchaseSubtotal.plus(purchaseTax)),
          promoCode: input.promoCode ?? null,
          paymentProvider: input.paymentProvider,
          paymentStatus: 'INITIATED',
          shippingAddressSnapshotJson: input.shippingAddress as object,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      const linesBySeller = new Map<string, typeof resolvedLines>();
      for (const line of resolvedLines) {
        const list = linesBySeller.get(line.item.offer.sellerId) ?? [];
        list.push(line);
        linesBySeller.set(line.item.offer.sellerId, list);
      }

      const sellerOrderIds: string[] = [];

      for (const [sellerId, sellerLines] of linesBySeller.entries()) {
        const hasBulky = sellerLines.some((l) => l.item.offer.requiresCustomDeliveryQuote);
        const orderSubtotal = sellerLines.reduce((acc, l) => acc.plus(l.lineSubtotal), d(0));
        const orderTax = sellerLines.reduce((acc, l) => acc.plus(l.lineTax), d(0));
        const deliveryFee = d(0); // Seller delivery rate cards can adjust before freight quote acceptance
        purchaseDelivery = purchaseDelivery.plus(deliveryFee);

        let commissionTotal = d(0);
        const computedItems = [];
        for (const l of sellerLines) {
          const comm = await this.commissionsService.calculateForLineTx(tx, {
            sellerId,
            categoryId: l.item.offer.masterProduct.categoryId,
            lineBaseAmount: toDbDecimalString(l.lineSubtotal),
          });
          commissionTotal = commissionTotal.plus(d(comm.commissionAmount));
          computedItems.push({ ...l, comm });
        }

        const grandTotal = orderSubtotal.plus(orderTax).plus(deliveryFee);
        const sellerNetAmount = grandTotal.minus(commissionTotal);

        const initialStatus = hasBulky ? 'AWAITING_DELIVERY_QUOTE' : 'PENDING';
        const sellerOrder = await tx.sellerOrder.create({
          data: {
            orderNumber: generateDocCode('ORD'),
            purchaseId: purchase.id,
            sellerId,
            status: initialStatus,
            currencyCode: 'NPR',
            itemsSubtotal: toDbDecimalString(orderSubtotal),
            deliveryFee: toDbDecimalString(deliveryFee),
            taxTotal: toDbDecimalString(orderTax),
            grandTotal: toDbDecimalString(grandTotal),
            commissionTotal: toDbDecimalString(commissionTotal),
            sellerNetAmount: toDbDecimalString(sellerNetAmount),
            deliveryMethod: hasBulky ? 'CUSTOM_FREIGHT' : input.deliveryMethod,
            customerContactSnapshotJson: {
              fullName: input.shippingAddress.contactName ?? user.fullName,
              phone: input.shippingAddress.contactPhone ?? null,
              city: input.shippingAddress.adminLevel2,
              street: input.shippingAddress.street,
            },
          },
        });
        sellerOrderIds.push(sellerOrder.id);

        await tx.orderStatusHistory.create({
          data: {
            sellerOrderId: sellerOrder.id,
            toStatus: initialStatus,
            actorId: user.id,
            actorRole: user.roles[0] ?? 'CUSTOMER',
            reason: 'Order created from checkout.',
          },
        });

        for (const line of computedItems) {
          const isVat = line.item.offer.seller.organization.taxRegistrationType === 'VAT_REGISTERED';
          await tx.orderItem.create({
            data: {
              sellerOrderId: sellerOrder.id,
              sellerOfferId: line.item.sellerOfferId,
              warehouseId: line.warehouseId,
              masterProductId: line.item.offer.masterProductId,
              variantId: line.item.offer.variantId,
              productNameSnapshot: line.item.offer.masterProduct.name,
              skuSnapshot: line.item.offer.sellerSku,
              sellingUnitSnapshot: line.item.offer.sellingUnitCode,
              conversionFactorSnapshot: line.item.offer.conversionFactorToBase,
              qtySellingUnit: line.item.qtySellingUnit,
              qtyBase: line.qtyBase,
              unitPrice: toDbDecimalString(line.unitPrice),
              taxRatePercent: isVat ? '13.0000' : '0.0000',
              taxAmount: toDbDecimalString(line.lineTax),
              lineTotal: toDbDecimalString(line.lineSubtotal.plus(line.lineTax)),
              commissionRuleSnapshotJson: line.comm.ruleSnapshot as object,
              commissionAmount: line.comm.commissionAmount,
            },
          });
        }

        // Reserve stock in deterministic sorted order for standard orders (bulky quotes await freight confirmation).
        if (!hasBulky) {
          const sortedForLock = [...computedItems].sort((a, b) =>
            `${a.warehouseId}:${a.item.offer.variantId}`.localeCompare(
              `${b.warehouseId}:${b.item.offer.variantId}`,
            ),
          );
          const ttlMinutes = input.paymentProvider === 'PAYBRIDGE' ? 15 : 24 * 60;
          const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
          for (const line of sortedForLock) {
            await this.inventoryService.reserveStockForTx(tx, {
              sellerId,
              warehouseId: line.warehouseId,
              variantId: line.item.offer.variantId,
              qtyBase: line.qtyBase,
              referenceType: 'SELLER_ORDER',
              referenceId: sellerOrder.id,
              expiresAt,
              actorId: user.id,
            });
          }
        }
      }

      const payment = await tx.payment.create({
        data: {
          purchaseId: purchase.id,
          provider: input.paymentProvider,
          amount: toDbDecimalString(purchaseSubtotal.plus(purchaseTax).plus(purchaseDelivery)),
          currencyCode: 'NPR',
          status: input.paymentProvider === 'COD' ? 'PENDING' : 'INITIATED',
        },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      await tx.outboxEvent.create({
        data: {
          eventType: 'checkout.purchase_created',
          aggregateType: 'Purchase',
          aggregateId: purchase.id,
          payloadJson: { purchaseNumber: purchase.purchaseNumber, sellerOrderIds, paymentId: payment.id },
        },
      });

      await this.auditService.record(
        {
          actorId: user.id,
          actorRole: user.roles[0] ?? 'CUSTOMER',
          action: 'checkout.purchase_created',
          entityType: 'Purchase',
          entityId: purchase.id,
          afterJson: { purchaseNumber: purchase.purchaseNumber, sellerOrderCount: sellerOrderIds.length },
          requestId,
        },
        tx,
      );

      return tx.purchase.findUniqueOrThrow({
        where: { id: purchase.id },
        include: { sellerOrders: { include: { items: true } }, payments: true },
      });
    });

    return result;
  }
}
