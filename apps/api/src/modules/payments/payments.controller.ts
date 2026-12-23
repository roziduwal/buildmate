import { Body, Controller, Headers, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { positiveDecimalStringSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { PaymentsService } from './payments.service.js';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const refundSchema = z
  .object({
    sellerOrderId: uuidSchema,
    amount: positiveDecimalStringSchema,
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Public()
  @Post('webhooks/payments/paybridge')
  @HttpCode(HttpStatus.OK)
  handlePaybridgeWebhook(
    @Req() req: RawBodyRequest,
    @Headers('x-paybridge-signature') signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(body), 'utf8');
    return this.paymentsService.handlePaybridgeWebhook(rawBody, signature, body as never);
  }

  @Post('admin/payments/:id/refund')
  @RequirePermissions('finance:refund:execute')
  refundPayment(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) paymentId: string,
    @Body(new ZodValidationPipe(refundSchema)) body: z.infer<typeof refundSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paymentsService.processRefund(
      actor,
      paymentId,
      body.sellerOrderId,
      body.amount,
      body.reason,
      req.requestId,
    );
  }
}
