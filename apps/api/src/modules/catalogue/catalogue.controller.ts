import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import {
  createBrandSchema,
  createCategorySchema,
  createMasterProductSchema,
  paginationQuerySchema,
  uuidSchema,
  z,
} from '@buildmate/validation';
import {
  CurrentSellerTenant,
  CurrentUser,
  Public,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CatalogueService } from './catalogue.service.js';

const submissionSchema = z
  .object({
    submissionType: z.enum(['NEW_PRODUCT', 'EDIT_REQUEST']),
    targetMasterProductId: uuidSchema.optional(),
    data: z.record(z.string(), z.unknown()),
  })
  .strict();

const moderateSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'MERGED_INTO_EXISTING']),
    notes: z.string().trim().max(1000).optional(),
    targetMasterProductId: uuidSchema.optional(),
  })
  .strict();

const productsQuerySchema = paginationQuerySchema.extend({
  categorySlug: z.string().trim().max(120).optional(),
  brandId: uuidSchema.optional(),
});

@Controller()
export class CatalogueController {
  constructor(private readonly catalogueService: CatalogueService) {}

  @Public()
  @Get('categories/tree')
  getCategoryTree() {
    return this.catalogueService.getCategoryTree();
  }

  @Public()
  @Get('categories/:slug')
  getCategoryBySlug(@Param('slug') slug: string) {
    return this.catalogueService.getCategoryBySlug(slug);
  }

  @Public()
  @Get('brands')
  listBrands() {
    return this.catalogueService.listBrands();
  }

  @Public()
  @Get('units')
  listUnits() {
    return this.catalogueService.listUnits();
  }

  @Public()
  @Get('products')
  async listPublicProducts(
    @Query(new ZodValidationPipe(productsQuerySchema)) query: z.infer<typeof productsQuerySchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    const { items, total } = await this.catalogueService.listPublicProducts(query);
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
  @Get('products/:slugOrId')
  getProductDetail(@Param('slugOrId') slugOrId: string) {
    return this.catalogueService.getPublicProductDetail(slugOrId);
  }

  // Seller submissions
  @Post('seller/product-submissions')
  @RequireSellerTenant()
  @RequirePermissions('catalogue:submission:create')
  submitProductRequest(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(submissionSchema)) body: z.infer<typeof submissionSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.catalogueService.submitProductRequest(tenant, body, req.requestId);
  }

  // Admin / Moderator
  @Post('admin/categories')
  @RequirePermissions('catalogue:taxonomy:manage')
  createCategory(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createCategorySchema)) body: z.infer<typeof createCategorySchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.catalogueService.createCategory(actor, body, req.requestId);
  }

  @Post('admin/brands')
  @RequirePermissions('catalogue:taxonomy:manage')
  createBrand(
    @Body(new ZodValidationPipe(createBrandSchema)) body: z.infer<typeof createBrandSchema>,
  ) {
    return this.catalogueService.createBrand(body);
  }

  @Post('admin/products')
  @RequirePermissions('catalogue:master_product:manage')
  createMasterProduct(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createMasterProductSchema))
    body: z.infer<typeof createMasterProductSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.catalogueService.createMasterProduct(actor, body, req.requestId);
  }

  @Get('admin/product-submissions')
  @RequirePermissions('catalogue:submission:review')
  listPendingSubmissions() {
    return this.catalogueService.listPendingSubmissions();
  }

  @Post('admin/product-submissions/:id/review')
  @RequirePermissions('catalogue:submission:review')
  moderateSubmission(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(moderateSchema)) body: z.infer<typeof moderateSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.catalogueService.moderateSubmission(
      actor,
      id,
      body.decision,
      body.notes,
      body.targetMasterProductId,
      req.requestId,
    );
  }
}
