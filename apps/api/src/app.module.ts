import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from './common/guards/permissions.guard.js';
import { TenantAccessGuard } from './common/guards/tenant-access.guard.js';
import { validateEnv } from './config/env.schema.js';
import { DatabaseModule } from './database/database.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CartModule } from './modules/cart/cart.module.js';
import { CatalogueModule } from './modules/catalogue/catalogue.module.js';
import { CheckoutModule } from './modules/checkout/checkout.module.js';
import { CommissionsModule } from './modules/commissions/commissions.module.js';
import { FilesModule } from './modules/files/files.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { OffersModule } from './modules/offers/offers.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { PlatformExtensionsModule } from './modules/platform/platform-extensions.module.js';
import { PosModule } from './modules/pos/pos.module.js';
import { ProcurementModule } from './modules/procurement/procurement.module.js';
import { QuotationsModule } from './modules/quotations/quotations.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { SellersModule } from './modules/sellers/sellers.module.js';
import { SettlementsModule } from './modules/settlements/settlements.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
      envFilePath: ['.env', '../../.env'],
    }),
    DatabaseModule,
    AuditModule,
    FilesModule,
    InventoryModule,
    CommissionsModule,
    AuthModule,
    UsersModule,
    RolesModule,
    SellersModule,
    CatalogueModule,
    OffersModule,
    SearchModule,
    CartModule,
    CheckoutModule,
    OrdersModule,
    PaymentsModule,
    SettlementsModule,
    PosModule,
    QuotationsModule,
    ProcurementModule,
    PlatformExtensionsModule,
    HealthModule,
  ],
  providers: [
    // Deny-by-default global guard pipeline: Auth -> Tenant Membership -> Permissions
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantAccessGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
