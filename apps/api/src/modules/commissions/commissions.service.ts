import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';

export interface CommissionCalcResult {
  commissionAmount: string;
  ruleSnapshot: {
    ruleId: string;
    code: string;
    scope: string;
    calcType: string;
    percentRate: string;
    fixedAmount: string;
  };
}

@Injectable()
export class CommissionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Precedence: SELLER override > CATEGORY > SUBSCRIPTION > PLATFORM DEFAULT.
   */
  async calculateForLineTx(
    tx: Prisma.TransactionClient,
    params: { sellerId: string; categoryId: string; lineBaseAmount: string },
  ): Promise<CommissionCalcResult> {
    const now = new Date();
    const activeRules = await tx.commissionRule.findMany({
      where: {
        isActive: true,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        AND: [
          {
            OR: [
              { scope: 'SELLER', sellerId: params.sellerId },
              { scope: 'CATEGORY', categoryId: params.categoryId },
              { scope: 'DEFAULT' },
            ],
          },
        ],
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    });

    const selected =
      activeRules.find((r) => r.scope === 'SELLER' && r.sellerId === params.sellerId) ??
      activeRules.find((r) => r.scope === 'CATEGORY' && r.categoryId === params.categoryId) ??
      activeRules.find((r) => r.scope === 'DEFAULT');

    if (!selected) {
      return {
        commissionAmount: '0.0000',
        ruleSnapshot: {
          ruleId: 'NONE',
          code: 'NO_RULE',
          scope: 'DEFAULT',
          calcType: 'PERCENT',
          percentRate: '0.0000',
          fixedAmount: '0.0000',
        },
      };
    }

    const base = d(params.lineBaseAmount);
    let fee: ReturnType<typeof d>;
    if (selected.calcType === 'PERCENT') {
      fee = base.times(d(selected.percentRate)).div(100);
    } else if (selected.calcType === 'FIXED') {
      fee = d(selected.fixedAmount);
    } else {
      fee = base.times(d(selected.percentRate)).div(100).plus(d(selected.fixedAmount));
    }
    if (fee.gt(base)) {
      fee = base;
    }

    return {
      commissionAmount: toDbDecimalString(fee),
      ruleSnapshot: {
        ruleId: selected.id,
        code: selected.code,
        scope: selected.scope,
        calcType: selected.calcType,
        percentRate: selected.percentRate.toString(),
        fixedAmount: selected.fixedAmount.toString(),
      },
    };
  }

  listRules() {
    return this.prisma.commissionRule.findMany({
      orderBy: [{ scope: 'asc' }, { priority: 'asc' }],
    });
  }

  createRule(data: {
    code: string;
    name: string;
    scope: 'DEFAULT' | 'CATEGORY' | 'SELLER' | 'SUBSCRIPTION';
    categoryId?: string;
    sellerId?: string;
    calcType: 'PERCENT' | 'FIXED' | 'HYBRID';
    percentRate: string;
    fixedAmount: string;
    priority: number;
  }) {
    return this.prisma.commissionRule.create({
      data: {
        code: data.code,
        name: data.name,
        scope: data.scope,
        categoryId: data.categoryId ?? null,
        sellerId: data.sellerId ?? null,
        calcType: data.calcType,
        percentRate: toDbDecimalString(data.percentRate),
        fixedAmount: toDbDecimalString(data.fixedAmount),
        priority: data.priority,
        currencyCode: 'NPR',
        isActive: true,
      },
    });
  }
}
