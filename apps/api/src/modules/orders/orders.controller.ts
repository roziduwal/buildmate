import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import { orderTransitionSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  CurrentUser,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { OrdersService } from './orders.service.js';

const shipmentSchema = z
  .object({
    driverName: z.string().trim().max(120).optional(),
    driverPhone: z.string().trim().max(32).optional(),
    vehicleInfo: z.string().trim().max(120).optional(),
  })
  .strict();

@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('orders')
  listMyPurchases(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.ordersService.listCustomerPurchases(user.id);
  }

  @Post('orders/seller-orders/:id/cancel')
  cancelOrder(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body('reason') reason?: string,
  ) {
    return this.ordersService.customerCancelOrder(user, id, reason);
  }

  @Get('seller/orders')
  @RequireSellerTenant()
  @RequirePermissions('order:seller_order:read')
  listSellerOrders(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.ordersService.listSellerOrders(tenant);
  }

  @Get('seller/orders/:id')
  @RequireSellerTenant()
  @RequirePermissions('order:seller_order:read')
  getSellerOrder(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.ordersService.getSellerOrderById(tenant, id);
  }

  @Post('seller/orders/:id/transition')
  @RequireSellerTenant()
  @RequirePermissions('order:seller_order:update_status')
  transitionSellerOrder(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(orderTransitionSchema)) body: z.infer<typeof orderTransitionSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.ordersService.transitionSellerOrder(
      tenant,
      id,
      body.toStatus,
      body.reason,
      req.requestId,
    );
  }

  @Post('seller/orders/:id/shipments')
  @RequireSellerTenant()
  @RequirePermissions('order:delivery:manage')
  createShipment(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(shipmentSchema)) body: z.infer<typeof shipmentSchema>,
  ) {
    return this.ordersService.createShipment(tenant, id, body);
  }
}
