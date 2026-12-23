import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SellerTenantContext } from '@buildmate/shared-types';
import { createOfferSchema, updateOfferSchema, z } from '@buildmate/validation';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createOffer(
    tenant: SellerTenantContext,
    input: z.infer<typeof createOfferSchema>,
    requestId?: string,
  ) {
    const seller = await this.prisma.seller.findUniqueOrThrow({ where: { id: tenant.sellerId } });
    if (seller.status !== 'APPROVED') {
      throw new ForbiddenException({
        code: 'SELLER_NOT_APPROVED',
        message: 'Only approved sellers can publish product offers.',
      });
    }

    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: input.variantId,
        masterProductId: input.masterProductId,
        masterProduct: { status: 'APPROVED', deletedAt: null },
      },
    });
    if (!variant) {
      throw new NotFoundException({
        code: 'MASTER_PRODUCT_VARIANT_NOT_FOUND',
        message: 'Approved master product variant not found.',
      });
    }

    const existingSku = await this.prisma.sellerOffer.findUnique({
      where: { sellerId_sellerSku: { sellerId: tenant.sellerId, sellerSku: input.sellerSku } },
    });
    if (existingSku) {
      throw new ConflictException({
        code: 'DUPLICATE_SELLER_SKU',
        message: `SKU "${input.sellerSku}" already exists in your store.`,
      });
    }

    if (input.warehouseIds && input.warehouseIds.length > 0) {
      const owned = await this.prisma.warehouse.count({
        where: { id: { in: input.warehouseIds }, sellerId: tenant.sellerId, deletedAt: null },
      });
      if (owned !== input.warehouseIds.length) {
        throw new BadRequestException({
          code: 'INVALID_WAREHOUSE_IDS',
          message: 'One or more warehouse IDs do not belong to your seller account.',
        });
      }
    }

    const offer = await this.prisma.$transaction(async (tx) => {
      const created = await tx.sellerOffer.create({
        data: {
          sellerId: tenant.sellerId,
          masterProductId: input.masterProductId,
          variantId: input.variantId,
          sellerSku: input.sellerSku,
          currencyCode: input.currencyCode,
          unitPrice: input.unitPrice,
          compareAtPrice: input.compareAtPrice ?? null,
          sellingUnitCode: input.sellingUnitCode,
          conversionFactorToBase: input.conversionFactorToBase,
          moq: input.moq,
          maxOrderQty: input.maxOrderQty ?? null,
          condition: input.condition,
          packagingInfo: input.packagingInfo ?? null,
          sellerWarranty: input.sellerWarranty ?? null,
          leadTimeDays: input.leadTimeDays,
          requiresCustomDeliveryQuote: input.requiresCustomDeliveryQuote,
          taxRuleCode: input.taxRuleCode ?? null,
          status: 'ACTIVE',
        },
      });

      if (input.priceTiers && input.priceTiers.length > 0) {
        await tx.offerPriceTier.createMany({
          data: input.priceTiers.map((t) => ({
            sellerOfferId: created.id,
            minQty: t.minQty,
            maxQty: t.maxQty ?? null,
            unitPrice: t.unitPrice,
          })),
        });
      }

      if (input.warehouseIds && input.warehouseIds.length > 0) {
        await tx.offerWarehouseAllocation.createMany({
          data: input.warehouseIds.map((warehouseId, idx) => ({
            sellerOfferId: created.id,
            warehouseId,
            priority: idx + 1,
            isEnabled: true,
          })),
        });
      }

      await this.auditService.record(
        {
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          tenantId: tenant.sellerId,
          action: 'offer.created',
          entityType: 'SellerOffer',
          entityId: created.id,
          afterJson: { sellerSku: created.sellerSku, unitPrice: input.unitPrice },
          requestId,
        },
        tx,
      );

      return tx.sellerOffer.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          priceTiers: true,
          allocations: true,
          masterProduct: { select: { id: true, name: true, slug: true } },
          variant: { select: { id: true, title: true, variantCode: true } },
        },
      });
    });

    return offer;
  }

  listMyOffers(tenant: SellerTenantContext) {
    return this.prisma.sellerOffer.findMany({
      where: { sellerId: tenant.sellerId, deletedAt: null },
      include: {
        masterProduct: { select: { id: true, productCode: true, name: true, slug: true } },
        variant: { select: { id: true, variantCode: true, title: true } },
        priceTiers: { orderBy: { minQty: 'asc' } },
        allocations: { select: { warehouseId: true, priority: true, isEnabled: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async updateMyOffer(
    tenant: SellerTenantContext,
    offerId: string,
    input: z.infer<typeof updateOfferSchema>,
    requestId?: string,
  ) {
    const existing = await this.prisma.sellerOffer.findFirst({
      where: { id: offerId, sellerId: tenant.sellerId, deletedAt: null },
    });
    if (!existing) {
      // Return 404 on missing or cross-tenant ID to prevent enumeration.
      throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Offer not found.' });
    }

    if (input.status === 'ACTIVE') {
      const seller = await this.prisma.seller.findUniqueOrThrow({ where: { id: tenant.sellerId } });
      if (seller.status !== 'APPROVED') {
        throw new ForbiddenException({
          code: 'SELLER_NOT_APPROVED',
          message: 'Only approved sellers can activate offers.',
        });
      }
    }

    const updated = await this.prisma.sellerOffer.update({
      where: { id: offerId },
      data: input,
      include: { priceTiers: true, allocations: true },
    });

    await this.auditService.record({
      actorId: tenant.userId,
      actorRole: tenant.roleCode,
      tenantId: tenant.sellerId,
      action: 'offer.updated',
      entityType: 'SellerOffer',
      entityId: offerId,
      afterJson: input,
      requestId,
    });
    return updated;
  }

  async getPublicStoreBySlug(slug: string) {
    const store = await this.prisma.store.findFirst({
      where: {
        slug,
        isPublic: true,
        deletedAt: null,
        seller: { status: 'APPROVED', deletedAt: null },
      },
      include: {
        seller: {
          select: {
            id: true,
            sellerCode: true,
            businessType: true,
            ratingAvg: true,
            ratingCount: true,
            branches: {
              where: { isActive: true, deletedAt: null },
              select: { id: true, name: true, phone: true, pickupEnabled: true, address: true },
            },
            offers: {
              where: { status: 'ACTIVE', deletedAt: null },
              include: {
                masterProduct: { select: { id: true, slug: true, name: true, brand: { select: { name: true } } } },
                variant: { select: { id: true, title: true } },
              },
              orderBy: { updatedAt: 'desc' },
              take: 50,
            },
          },
        },
      },
    });
    if (!store) {
      throw new NotFoundException({ code: 'STORE_NOT_FOUND', message: 'Store not found.' });
    }
    return store;
  }
}
