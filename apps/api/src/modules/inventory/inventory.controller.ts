import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import type { SellerTenantContext } from '@buildmate/shared-types';
import { createStockTransferSchema, stockAdjustSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { InventoryService } from './inventory.service.js';

@Controller('seller/inventory')
@RequireSellerTenant()
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('balances')
  @RequirePermissions('inventory:stock:read')
  listBalances(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.inventoryService.listBalances(tenant, warehouseId);
  }

  @Get('alerts')
  @RequirePermissions('inventory:stock:read')
  async listLowStockAlerts(@CurrentSellerTenant() tenant: SellerTenantContext) {
    const balances = await this.inventoryService.listBalances(tenant);
    return balances.filter((b) => b.isLowStock);
  }

  @Get('movements')
  @RequirePermissions('inventory:stock:read')
  listMovements(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Query('variantId') variantId?: string,
  ) {
    return this.inventoryService.listMovements(tenant, variantId);
  }

  @Post('adjust')
  @RequirePermissions('inventory:stock:adjust')
  adjustStock(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(stockAdjustSchema)) body: z.infer<typeof stockAdjustSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.inventoryService.adjustStock(tenant, body, req.requestId);
  }

  @Post('transfers')
  @RequirePermissions('inventory:transfer:manage')
  createTransfer(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createStockTransferSchema))
    body: z.infer<typeof createStockTransferSchema>,
  ) {
    return this.inventoryService.createTransfer(tenant, body);
  }

  @Post('transfers/:id/receive')
  @RequirePermissions('inventory:transfer:manage')
  receiveTransfer(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.inventoryService.receiveTransfer(tenant, id);
  }
}
