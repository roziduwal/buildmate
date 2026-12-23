import { Controller, Delete, Get, Post, Query, Req } from '@nestjs/common';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { paginationQuerySchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentUser,
  Public,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { PrismaService } from '../../database/prisma.service.js';

const searchQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(160).optional(),
  categorySlug: z.string().trim().max(120).optional(),
  brandId: uuidSchema.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'newest']).default('relevance'),
});

@Controller('search')
export class SearchController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('products')
  async searchProducts(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: z.infer<typeof searchQuerySchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    const q = query.q?.trim();
    const where = {
      status: 'APPROVED' as const,
      deletedAt: null,
      ...(query.categorySlug
        ? {
            category: {
              OR: [
                { slug: query.categorySlug },
                { path: { contains: `/${query.categorySlug}/` } },
              ],
            },
          }
        : {}),
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { modelNumber: { contains: q, mode: 'insensitive' as const } },
              { productCode: { contains: q, mode: 'insensitive' as const } },
              { gtin: { contains: q, mode: 'insensitive' as const } },
              { brand: { name: { contains: q, mode: 'insensitive' as const } } },
              { offers: { some: { sellerSku: { contains: q, mode: 'insensitive' as const }, status: 'ACTIVE' as const } } },
              { attributeValues: { some: { valueText: { contains: q, mode: 'insensitive' as const } } } },
            ],
          }
        : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            offers: {
              some: {
                status: 'ACTIVE' as const,
                deletedAt: null,
                ...(query.minPrice !== undefined ? { unitPrice: { gte: query.minPrice } } : {}),
                ...(query.maxPrice !== undefined ? { unitPrice: { lte: query.maxPrice } } : {}),
              },
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.masterProduct.findMany({
        where,
        include: {
          category: { select: { slug: true, name: true } },
          brand: { select: { id: true, slug: true, name: true } },
          offers: {
            where: { status: 'ACTIVE', deletedAt: null, seller: { status: 'APPROVED', deletedAt: null } },
            select: { id: true, unitPrice: true, currencyCode: true, sellingUnitCode: true, moq: true },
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
        orderBy: query.sort === 'newest' ? { createdAt: 'desc' } : { name: 'asc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.masterProduct.count({ where }),
    ]);

    if (query.sort === 'price_asc' || query.sort === 'price_desc') {
      items.sort((a, b) => {
        const pa = Number(a.offers[0]?.unitPrice ?? Number.MAX_SAFE_INTEGER);
        const pb = Number(b.offers[0]?.unitPrice ?? Number.MAX_SAFE_INTEGER);
        return query.sort === 'price_asc' ? pa - pb : pb - pa;
      });
    }

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      data: items,
      meta: {
        requestId: req.requestId ?? 'unknown',
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
      },
    };
  }

  @Public()
  @Get('autocomplete')
  async autocomplete(@Query('q') rawQ = '') {
    const q = rawQ.trim();
    if (q.length < 2) return { products: [], brands: [], categories: [] };

    const [products, brands, categories] = await Promise.all([
      this.prisma.masterProduct.findMany({
        where: {
          status: 'APPROVED',
          deletedAt: null,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { modelNumber: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { slug: true, name: true, modelNumber: true },
        take: 6,
      }),
      this.prisma.brand.findMany({
        where: { isActive: true, name: { contains: q, mode: 'insensitive' } },
        select: { id: true, slug: true, name: true },
        take: 4,
      }),
      this.prisma.category.findMany({
        where: { isActive: true, name: { contains: q, mode: 'insensitive' } },
        select: { slug: true, name: true },
        take: 4,
      }),
    ]);

    return { products, brands, categories };
  }

  @Get('history')
  getHistory(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.prisma.searchHistory.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  @Post('history')
  recordHistory(@CurrentUser() user: AuthenticatedUserSummary, @Query('q') q = '') {
    const trimmed = q.trim().slice(0, 200);
    if (!trimmed) return { recorded: false };
    return this.prisma.searchHistory.create({ data: { userId: user.id, query: trimmed } });
  }

  @Delete('history')
  async clearHistory(@CurrentUser() user: AuthenticatedUserSummary) {
    await this.prisma.searchHistory.deleteMany({ where: { userId: user.id } });
    return { cleared: true };
  }

  @Get('recently-viewed')
  getRecentlyViewed(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.prisma.recentlyViewedProduct.findMany({
      where: { userId: user.id },
      include: { masterProduct: { select: { id: true, slug: true, name: true } } },
      orderBy: { viewedAt: 'desc' },
      take: 12,
    });
  }
}
