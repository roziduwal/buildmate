import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import {
  createBrandSchema,
  createCategorySchema,
  createMasterProductSchema,
  z,
} from '@buildmate/validation';
import { generateDocCode, slugify } from '../../common/utils/codes.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class CatalogueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getCategoryTree() {
    const all = await this.prisma.category.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
    const byParent = new Map<string | null, typeof all>();
    for (const cat of all) {
      const list = byParent.get(cat.parentId) ?? [];
      list.push(cat);
      byParent.set(cat.parentId, list);
    }
    const build = (parentId: string | null): unknown[] =>
      (byParent.get(parentId) ?? []).map((cat) => ({
        ...cat,
        children: build(cat.id),
      }));
    return build(null);
  }

  async getCategoryBySlug(slug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug, isActive: true, deletedAt: null },
      include: {
        children: { where: { isActive: true, deletedAt: null }, orderBy: { sortOrder: 'asc' } },
        attributes: {
          include: { attribute: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!category) {
      throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'Category not found.' });
    }
    return category;
  }

  async createCategory(
    actor: AuthenticatedUserSummary,
    input: z.infer<typeof createCategorySchema>,
    requestId?: string,
  ) {
    let level = 0;
    let path = `/${input.slug}`;
    if (input.parentId) {
      const parent = await this.prisma.category.findUnique({ where: { id: input.parentId } });
      if (!parent) {
        throw new NotFoundException({ code: 'PARENT_CATEGORY_NOT_FOUND', message: 'Parent category not found.' });
      }
      level = parent.level + 1;
      path = `${parent.path}/${input.slug}`;
    }

    const category = await this.prisma.category.create({
      data: { ...input, level, path },
    });
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.roles[0] ?? null,
      action: 'catalogue.category_created',
      entityType: 'Category',
      entityId: category.id,
      afterJson: { slug: category.slug, path },
      requestId,
    });
    return category;
  }

  listBrands() {
    return this.prisma.brand.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
  }

  createBrand(input: z.infer<typeof createBrandSchema>) {
    return this.prisma.brand.create({ data: input });
  }

  listUnits() {
    return this.prisma.unitOfMeasure.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });
  }

  async findDuplicates(params: { name: string; gtin?: string; modelNumber?: string }) {
    const candidates = await this.prisma.masterProduct.findMany({
      where: {
        deletedAt: null,
        OR: [
          ...(params.gtin ? [{ gtin: params.gtin }] : []),
          ...(params.modelNumber
            ? [{ modelNumber: { equals: params.modelNumber, mode: 'insensitive' as const } }]
            : []),
          { name: { contains: params.name.slice(0, 24), mode: 'insensitive' as const } },
        ],
      },
      select: { id: true, productCode: true, name: true, modelNumber: true, gtin: true, status: true },
      take: 10,
    });
    return candidates;
  }

  async createMasterProduct(
    actor: AuthenticatedUserSummary,
    input: z.infer<typeof createMasterProductSchema>,
    requestId?: string,
  ) {
    if (!input.isUnbrandedCommodity && !input.brandId) {
      throw new BadRequestException({
        code: 'BRAND_REQUIRED',
        message: 'Brand is required unless product is marked as an unbranded commodity.',
      });
    }
    if (input.gtin) {
      const existing = await this.prisma.masterProduct.findUnique({ where: { gtin: input.gtin } });
      if (existing) {
        throw new ConflictException({
          code: 'DUPLICATE_GTIN',
          message: `A master product with GTIN ${input.gtin} already exists.`,
        });
      }
    }

    const baseSlug = input.slug ?? slugify(input.name);
    const slugExists = await this.prisma.masterProduct.findUnique({ where: { slug: baseSlug } });
    const slug = slugExists ? `${baseSlug}-${generateDocCode('P').slice(-6).toLowerCase()}` : baseSlug;

    const attrDefs =
      input.attributes.length > 0
        ? await this.prisma.productAttribute.findMany({
            where: { code: { in: input.attributes.map((a) => a.attributeCode) } },
          })
        : [];
    const attrByCode = new Map(attrDefs.map((a) => [a.code, a]));

    const created = await this.prisma.$transaction(async (tx) => {
      const product = await tx.masterProduct.create({
        data: {
          productCode: generateDocCode('PRD'),
          slug,
          categoryId: input.categoryId,
          brandId: input.brandId ?? null,
          manufacturerId: input.manufacturerId ?? null,
          name: input.name,
          modelNumber: input.modelNumber ?? null,
          gtin: input.gtin ?? null,
          isUnbrandedCommodity: input.isUnbrandedCommodity,
          baseUnitCode: input.baseUnitCode,
          description: input.description,
          warrantySummary: input.warrantySummary ?? null,
          status: 'APPROVED',
        },
      });

      for (const [index, image] of input.images.entries()) {
        await tx.productImage.create({
          data: {
            masterProductId: product.id,
            url: image.url,
            altText: image.altText ?? input.name,
            sortOrder: index,
            isPrimary: image.isPrimary ?? index === 0,
          },
        });
      }

      for (const variant of input.variants) {
        await tx.productVariant.create({
          data: {
            masterProductId: product.id,
            variantCode: generateDocCode('VAR'),
            title: variant.title,
            gtin: variant.gtin ?? null,
            barcode: variant.barcode ?? null,
            attributesJson: variant.attributesJson as object,
            weightKg: variant.weightKg ?? null,
          },
        });
      }

      for (const attr of input.attributes) {
        const def = attrByCode.get(attr.attributeCode);
        if (!def) continue;
        await tx.productAttributeValue.create({
          data: {
            masterProductId: product.id,
            attributeId: def.id,
            valueText: attr.valueText ?? null,
            valueNumber: attr.valueNumber ?? null,
            valueBool: attr.valueBool ?? null,
            unitCode: attr.unitCode ?? null,
          },
        });
      }

      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          action: 'catalogue.master_product_created',
          entityType: 'MasterProduct',
          entityId: product.id,
          afterJson: { productCode: product.productCode, name: product.name },
          requestId,
        },
        tx,
      );

      return tx.masterProduct.findUniqueOrThrow({
        where: { id: product.id },
        include: {
          category: true,
          brand: true,
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: true,
          attributeValues: { include: { attribute: true } },
        },
      });
    });

    return created;
  }

  async listPublicProducts(params: { page: number; limit: number; categorySlug?: string; brandId?: string }) {
    const where = {
      status: 'APPROVED' as const,
      deletedAt: null,
      ...(params.categorySlug
        ? {
            category: {
              OR: [
                { slug: params.categorySlug },
                { path: { contains: `/${params.categorySlug}/` } },
              ],
            },
          }
        : {}),
      ...(params.brandId ? { brandId: params.brandId } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.masterProduct.findMany({
        where,
        include: {
          category: { select: { id: true, slug: true, name: true } },
          brand: { select: { id: true, slug: true, name: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
          variants: { where: { isActive: true }, take: 5 },
          offers: {
            where: { status: 'ACTIVE', deletedAt: null, seller: { status: 'APPROVED', deletedAt: null } },
            select: { id: true, unitPrice: true, currencyCode: true, moq: true, sellingUnitCode: true },
            orderBy: { unitPrice: 'asc' },
            take: 1,
          },
          _count: {
            select: {
              offers: {
                where: { status: 'ACTIVE', deletedAt: null, seller: { status: 'APPROVED', deletedAt: null } },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.masterProduct.count({ where }),
    ]);

    return { items, total };
  }

  async getPublicProductDetail(slugOrId: string) {
    const isUuid = /^[0-9a-f-]{36}$/i.test(slugOrId);
    const product = await this.prisma.masterProduct.findFirst({
      where: {
        deletedAt: null,
        status: 'APPROVED',
        ...(isUuid ? { id: slugOrId } : { slug: slugOrId }),
      },
      include: {
        category: true,
        brand: true,
        manufacturer: true,
        baseUnit: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { where: { isActive: true } },
        attributeValues: { include: { attribute: true } },
        offers: {
          where: {
            status: 'ACTIVE',
            deletedAt: null,
            seller: { status: 'APPROVED', deletedAt: null },
          },
          include: {
            seller: {
              select: {
                id: true,
                sellerCode: true,
                ratingAvg: true,
                ratingCount: true,
                store: { select: { slug: true, name: true, logoUrl: true } },
                organization: { select: { taxRegistrationType: true } },
              },
            },
            variant: { select: { id: true, title: true, variantCode: true } },
            priceTiers: { orderBy: { minQty: 'asc' } },
            allocations: {
              where: { isEnabled: true },
              include: {
                warehouse: {
                  include: {
                    inventoryBalances: true,
                  },
                },
              },
            },
          },
          orderBy: { unitPrice: 'asc' },
        },
        reviews: {
          where: { status: 'PUBLISHED' },
          include: { author: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    return product;
  }

  // Seller catalogue submissions (cannot edit approved global specs directly!)
  async submitProductRequest(
    tenant: SellerTenantContext,
    payload: { submissionType: 'NEW_PRODUCT' | 'EDIT_REQUEST'; targetMasterProductId?: string; data: Record<string, unknown> },
    requestId?: string,
  ) {
    const name = typeof payload.data.name === 'string' ? payload.data.name : '';
    const gtin = typeof payload.data.gtin === 'string' ? payload.data.gtin : undefined;
    const modelNumber =
      typeof payload.data.modelNumber === 'string' ? payload.data.modelNumber : undefined;

    const duplicates =
      payload.submissionType === 'NEW_PRODUCT' && name.length >= 3
        ? await this.findDuplicates({ name, gtin, modelNumber })
        : [];

    const submission = await this.prisma.productSubmission.create({
      data: {
        sellerId: tenant.sellerId,
        submissionType: payload.submissionType,
        targetMasterProductId: payload.targetMasterProductId ?? null,
        payloadJson: payload.data as object,
        duplicateCandidatesJson: duplicates,
        status: 'PENDING_REVIEW',
      },
    });

    await this.auditService.record({
      actorId: tenant.userId,
      actorRole: tenant.roleCode,
      tenantId: tenant.sellerId,
      action: 'catalogue.submission_created',
      entityType: 'ProductSubmission',
      entityId: submission.id,
      afterJson: { submissionType: payload.submissionType, duplicateCount: duplicates.length },
      requestId,
    });

    return submission;
  }

  listPendingSubmissions() {
    return this.prisma.productSubmission.findMany({
      where: { status: { in: ['PENDING_REVIEW', 'CHANGES_REQUESTED'] } },
      include: {
        seller: { select: { id: true, sellerCode: true, store: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async moderateSubmission(
    actor: AuthenticatedUserSummary,
    submissionId: string,
    decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED' | 'MERGED_INTO_EXISTING',
    notes?: string,
    targetMasterProductId?: string,
    requestId?: string,
  ) {
    const submission = await this.prisma.productSubmission.findUnique({
      where: { id: submissionId },
    });
    if (!submission) {
      throw new NotFoundException({ code: 'SUBMISSION_NOT_FOUND', message: 'Submission not found.' });
    }

    const updated = await this.prisma.productSubmission.update({
      where: { id: submissionId },
      data: {
        status: decision,
        moderatorId: actor.id,
        notes: notes ?? null,
        ...(targetMasterProductId ? { targetMasterProductId } : {}),
      },
    });
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.roles[0] ?? null,
      action: 'catalogue.submission_moderated',
      entityType: 'ProductSubmission',
      entityId: submissionId,
      afterJson: { decision, notes: notes ?? null },
      requestId,
    });
    return updated;
  }
}
