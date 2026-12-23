import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { API_HEADERS } from '@buildmate/shared-constants';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { checkoutSchema, z } from '@buildmate/validation';
import { CurrentUser, type AuthenticatedRequest } from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CheckoutService } from './checkout.service.js';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post()
  checkout(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(checkoutSchema)) body: z.infer<typeof checkoutSchema>,
    @Headers(API_HEADERS.IDEMPOTENCY_KEY) idempotencyKey: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.checkoutService.executeCheckout(user, body, idempotencyKey, req.requestId);
  }
}
