import { BadRequestException, Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import { uuidSchema } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  CurrentUser,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Controller()
export class SettlementsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get('seller/finance/summary')
  @RequireSellerTenant()
  @RequirePermissions('finance:statement:read_own')
  async getSellerSummary(@CurrentSellerTenant() tenant: SellerTenantContext) {
    const [wallet, entries, settlements] = await Promise.all([
      this.prisma.sellerWallet.findUnique({ where: { sellerId: tenant.sellerId } }),
      this.prisma.sellerLedgerEntry.findMany({
        where: { sellerId: tenant.sellerId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.settlement.findMany({
        where: { sellerId: tenant.sellerId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    return { wallet, entries, settlements };
  }

  @Post('admin/settlements/generate/:sellerId')
  @RequirePermissions('finance:settlement:approve')
  async generateSettlement(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('sellerId', new ZodValidationPipe(uuidSchema)) sellerId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.sellerWallet.findUnique({ where: { sellerId } });
      if (!wallet || d(wallet.availableBalance).lte(0)) {
        throw new BadRequestException({
          code: 'NO_AVAILABLE_BALANCE',
          message: 'Seller has no positive available balance to settle.',
        });
      }

      const available = d(wallet.availableBalance);
      const codDue = d(wallet.codCommissionDue);
      const offset = codDue.gt(available) ? available : codDue;
      const net = available.minus(offset);

      const settlement = await tx.settlement.create({
        data: {
          settlementNumber: generateDocCode('SET'),
          sellerId,
          currencyCode: wallet.currencyCode,
          grossAmount: toDbDecimalString(available),
          codCommissionOffset: toDbDecimalString(offset),
          netPayoutAmount: toDbDecimalString(net),
          status: 'PAID',
          approvedById: actor.id,
          paidAt: new Date(),
          lines: {
            create: {
              referenceType: 'WALLET_AVAILABLE',
              referenceId: wallet.id,
              amount: toDbDecimalString(net),
              description: 'Settlement payout of cleared available balance.',
            },
          },
        },
      });

      await tx.sellerWallet.update({
        where: { id: wallet.id },
        data: {
          availableBalance: '0.0000',
          codCommissionDue: toDbDecimalString(codDue.minus(offset)),
          paidOutTotal: toDbDecimalString(d(wallet.paidOutTotal).plus(net)),
          version: { increment: 1 },
        },
      });
      await tx.sellerLedgerEntry.create({
        data: {
          sellerId,
          walletId: wallet.id,
          entryType: 'SETTLEMENT_PAYOUT',
          bucket: 'AVAILABLE',
          amountDelta: toDbDecimalString(available.negated()),
          referenceType: 'SETTLEMENT',
          referenceId: settlement.id,
        },
      });

      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          tenantId: sellerId,
          action: 'finance.settlement_paid',
          entityType: 'Settlement',
          entityId: settlement.id,
          afterJson: { netPayoutAmount: toDbDecimalString(net), codOffset: toDbDecimalString(offset) },
          requestId: req.requestId,
        },
        tx,
      );

      return settlement;
    });
  }
}
