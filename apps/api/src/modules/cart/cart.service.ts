import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrCreateUserCart(userId: string) {
    const existing = await this.prisma.cart.findFirst({ where: { userId } });
    if (existing) return existing;
    return this.prisma.cart.create({ data: { userId, currencyCode: 'NPR' } });
  }

  async getGroupedCart(userId: string) {
    const cart = await this.prisma.cart.findFirst({
      where: { userId },
      include: {
        items: {
          include: {
            offer: {
              include: {
                seller: {
                  select: {
                    id: true,
                    sellerCode: true,
                    store: { select: { slug: true, name: true } },
                    organization: { select: { taxRegistrationType: true } },
                  },
                },
                masterProduct: { select: { id: true, slug: true, name: true } },
                variant: { select: { id: true, title: true } },
                priceTiers: { orderBy: { minQty: 'asc' } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      return { groups: [], itemsSubtotal: '0.0000', taxTotal: '0.0000', grandTotal: '0.0000' };
    }

    const groupMap = new Map<
      string,
      {
        sellerId: string;
        storeName: string;
        storeSlug: string;
        taxRegistrationType: string;
        items: unknown[];
        subtotal: ReturnType<typeof d>;
        taxTotal: ReturnType<typeof d>;
      }
    >();

    let grandSubtotal = d(0);
    let grandTax = d(0);

    for (const item of cart.items) {
      const qty = d(item.qtySellingUnit);
      let unitPrice = d(item.offer.unitPrice);
      for (const tier of item.offer.priceTiers) {
        if (qty.gte(d(tier.minQty)) && (!tier.maxQty || qty.lte(d(tier.maxQty)))) {
          unitPrice = d(tier.unitPrice);
        }
      }
      const lineSubtotal = unitPrice.times(qty);
      const isVat = item.offer.seller.organization.taxRegistrationType === 'VAT_REGISTERED';
      const lineTax = isVat ? lineSubtotal.times(d('0.13')) : d(0);

      grandSubtotal = grandSubtotal.plus(lineSubtotal);
      grandTax = grandTax.plus(lineTax);

      const group = groupMap.get(item.offer.sellerId) ?? {
        sellerId: item.offer.sellerId,
        storeName: item.offer.seller.store?.name ?? item.offer.seller.sellerCode,
        storeSlug: item.offer.seller.store?.slug ?? '',
        taxRegistrationType: item.offer.seller.organization.taxRegistrationType,
        items: [],
        subtotal: d(0),
        taxTotal: d(0),
      };
      group.subtotal = group.subtotal.plus(lineSubtotal);
      group.taxTotal = group.taxTotal.plus(lineTax);
      group.items.push({
        id: item.id,
        sellerOfferId: item.sellerOfferId,
        qtySellingUnit: toDbDecimalString(qty),
        unitPrice: toDbDecimalString(unitPrice),
        lineSubtotal: toDbDecimalString(lineSubtotal),
        lineTax: toDbDecimalString(lineTax),
        requiresCustomDeliveryQuote: item.offer.requiresCustomDeliveryQuote,
        offer: item.offer,
      });
      groupMap.set(item.offer.sellerId, group);
    }

    return {
      cartId: cart.id,
      groups: Array.from(groupMap.values()).map((g) => ({
        ...g,
        subtotal: toDbDecimalString(g.subtotal),
        taxTotal: toDbDecimalString(g.taxTotal),
        groupTotal: toDbDecimalString(g.subtotal.plus(g.taxTotal)),
      })),
      itemsSubtotal: toDbDecimalString(grandSubtotal),
      taxTotal: toDbDecimalString(grandTax),
      grandTotal: toDbDecimalString(grandSubtotal.plus(grandTax)),
    };
  }

  async addItem(userId: string, sellerOfferId: string, qtySellingUnit: string) {
    const offer = await this.prisma.sellerOffer.findFirst({
      where: {
        id: sellerOfferId,
        status: 'ACTIVE',
        deletedAt: null,
        seller: { status: 'APPROVED', deletedAt: null },
      },
    });
    if (!offer) {
      throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Active offer not found.' });
    }

    const qty = d(qtySellingUnit);
    if (qty.lt(d(offer.moq))) {
      throw new BadRequestException({
        code: 'BELOW_MOQ',
        message: `Minimum order quantity is ${offer.moq.toString()}.`,
      });
    }

    const cart = await this.getOrCreateUserCart(userId);
    await this.prisma.cartItem.upsert({
      where: { cartId_sellerOfferId: { cartId: cart.id, sellerOfferId } },
      update: { qtySellingUnit: toDbDecimalString(qty) },
      create: { cartId: cart.id, sellerOfferId, qtySellingUnit: toDbDecimalString(qty) },
    });
    return this.getGroupedCart(userId);
  }

  async removeItem(userId: string, itemId: string) {
    const cart = await this.prisma.cart.findFirst({ where: { userId } });
    if (!cart) return this.getGroupedCart(userId);
    await this.prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    return this.getGroupedCart(userId);
  }
}
