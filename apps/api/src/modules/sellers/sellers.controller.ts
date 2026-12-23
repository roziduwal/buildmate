import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import {
  createBranchSchema,
  createPayoutAccountSchema,
  createSellerApplicationSchema,
  createWarehouseSchema,
  paginationQuerySchema,
  reviewKybSchema,
  updateStoreSchema,
  uuidSchema,
  z,
} from '@buildmate/validation';
import {
  CurrentSellerTenant,
  CurrentUser,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { SellersService } from './sellers.service.js';

const adminSellersQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED', 'REACTIVATED'])
    .optional(),
});

@Controller()
export class SellersController {
  constructor(private readonly sellersService: SellersService) {}

  @Post('sellers/applications')
  createApplication(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createSellerApplicationSchema))
    body: z.infer<typeof createSellerApplicationSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.createApplication(user, body, req.requestId);
  }

  @Get('sellers/applications/mine')
  getMyApplications(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.sellersService.getMyApplications(user.id);
  }

  @Post('seller/documents')
  @RequireSellerTenant()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadDocument(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body('docType') docType: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'A file upload is required.' });
    }
    return this.sellersService.uploadVerificationDocument(
      tenant,
      docType || 'BUSINESS_REGISTRATION',
      file,
      req.requestId,
    );
  }

  @Post('seller/application/submit')
  @RequireSellerTenant()
  submitApplication(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.submitApplication(tenant, req.requestId);
  }

  @Get('seller/store')
  @RequireSellerTenant()
  getMyStore(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.sellersService.getMyStore(tenant);
  }

  @Patch('seller/store')
  @RequireSellerTenant()
  @RequirePermissions('seller:store:update')
  updateMyStore(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(updateStoreSchema)) body: z.infer<typeof updateStoreSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.updateMyStore(tenant, body, req.requestId);
  }

  @Get('seller/branches')
  @RequireSellerTenant()
  listBranches(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.sellersService.listBranches(tenant);
  }

  @Post('seller/branches')
  @RequireSellerTenant()
  @RequirePermissions('seller:branch:manage')
  createBranch(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createBranchSchema)) body: z.infer<typeof createBranchSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.createBranch(tenant, body, req.requestId);
  }

  @Get('seller/warehouses')
  @RequireSellerTenant()
  listWarehouses(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.sellersService.listWarehouses(tenant);
  }

  @Post('seller/warehouses')
  @RequireSellerTenant()
  @RequirePermissions('seller:branch:manage')
  createWarehouse(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createWarehouseSchema)) body: z.infer<typeof createWarehouseSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.createWarehouse(tenant, body, req.requestId);
  }

  @Get('seller/payout-accounts')
  @RequireSellerTenant()
  @RequirePermissions('seller:payout_account:read_masked')
  listPayoutAccounts(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.sellersService.listPayoutAccounts(tenant);
  }

  @Post('seller/payout-accounts')
  @RequireSellerTenant()
  @RequirePermissions('seller:payout_account:manage')
  addPayoutAccount(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createPayoutAccountSchema))
    body: z.infer<typeof createPayoutAccountSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.addPayoutAccount(tenant, body, req.requestId);
  }

  // Admin KYB
  @Get('admin/sellers')
  @RequirePermissions('kyb:seller:review')
  async adminListSellers(
    @Query(new ZodValidationPipe(adminSellersQuerySchema))
    query: z.infer<typeof adminSellersQuerySchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    const { items, total } = await this.sellersService.adminListSellers(query);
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

  @Post('admin/sellers/:id/review')
  @RequirePermissions('kyb:seller:review')
  adminReviewSeller(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) sellerId: string,
    @Body(new ZodValidationPipe(reviewKybSchema)) body: z.infer<typeof reviewKybSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.adminReviewSeller(actor, sellerId, body, req.requestId);
  }

  @Get('admin/documents/:docId/signed-url')
  @RequirePermissions('kyb:document:read_private')
  getSignedDocumentUrl(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('docId', new ZodValidationPipe(uuidSchema)) docId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.sellersService.adminGetDocumentSignedUrl(actor, docId, req.requestId);
  }
}
