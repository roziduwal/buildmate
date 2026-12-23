import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { SellerTenantContext } from '@buildmate/shared-types';
import { createOfferSchema, updateOfferSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  Public,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { OffersService } from './offers.service.js';

@Controller()
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Post('seller/offers')
  @RequireSellerTenant()
  @RequirePermissions('offer:seller_offer:manage')
  createOffer(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createOfferSchema)) body: z.infer<typeof createOfferSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.offersService.createOffer(tenant, body, req.requestId);
  }

  @Get('seller/offers')
  @RequireSellerTenant()
  @RequirePermissions('offer:seller_offer:read')
  listMyOffers(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.offersService.listMyOffers(tenant);
  }

  @Patch('seller/offers/:id')
  @RequireSellerTenant()
  @RequirePermissions('offer:seller_offer:manage')
  updateMyOffer(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(updateOfferSchema)) body: z.infer<typeof updateOfferSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.offersService.updateMyOffer(tenant, id, body, req.requestId);
  }

  @Public()
  @Get('stores/:slug')
  getPublicStore(@Param('slug') slug: string) {
    return this.offersService.getPublicStoreBySlug(slug);
  }
}
