import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import {
  createDisputeSchema,
  createProjectSchema,
  createReviewSchema,
  resolveDisputeSchema,
  uuidSchema,
  z,
} from '@buildmate/validation';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, roundDisplayMoney, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

// --- Phase 15: Reviews, Disputes, Notifications ---
@Controller()
export class TrustController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Post('reviews')
  @RequirePermissions('review:item:create')
  async createVerifiedReview(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createReviewSchema)) body: z.infer<typeof createReviewSchema>,
  ) {
    const orderItem = await this.prisma.orderItem.findFirst({
      where: {
        id: body.orderItemId,
        sellerOrder: {
          purchase: { customerId: user.id },
          status: { in: ['DELIVERED', 'COMPLETED'] },
        },
      },
      include: { sellerOrder: true },
    });
    if (!orderItem) {
      throw new BadRequestException({
        code: 'VERIFIED_PURCHASE_REQUIRED',
        message: 'You can only review products from delivered or completed orders.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: {
          orderItemId: orderItem.id,
          masterProductId: orderItem.masterProductId,
          sellerId: orderItem.sellerOrder.sellerId,
          authorId: user.id,
          productRating: body.productRating,
          sellerRating: body.sellerRating,
          title: body.title ?? null,
          comment: body.comment ?? null,
          status: 'PUBLISHED',
        },
      });
      const agg = await tx.review.aggregate({
        where: { sellerId: orderItem.sellerOrder.sellerId, status: 'PUBLISHED' },
        _avg: { sellerRating: true },
        _count: { id: true },
      });
      await tx.seller.update({
        where: { id: orderItem.sellerOrder.sellerId },
        data: {
          ratingAvg: (agg._avg.sellerRating ?? 0).toFixed(2),
          ratingCount: agg._count.id,
        },
      });
      return review;
    });
  }

  @Post('disputes')
  @RequirePermissions('dispute:case:open')
  async openDispute(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createDisputeSchema)) body: z.infer<typeof createDisputeSchema>,
  ) {
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: body.sellerOrderId, purchase: { customerId: user.id } },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    return this.prisma.$transaction(async (tx) => {
      const dispute = await tx.dispute.create({
        data: {
          caseNumber: generateDocCode('DSP'),
          sellerOrderId: order.id,
          sellerId: order.sellerId,
          openedById: user.id,
          reason: body.reason,
          description: body.description,
          status: 'OPEN',
        },
      });
      // Freeze pending clearing balance into onHoldBalance while dispute is open.
      const wallet = await tx.sellerWallet.findUnique({ where: { sellerId: order.sellerId } });
      if (wallet && d(wallet.pendingClearing).gte(d(order.sellerNetAmount))) {
        await tx.sellerWallet.update({
          where: { id: wallet.id },
          data: {
            pendingClearing: toDbDecimalString(d(wallet.pendingClearing).minus(d(order.sellerNetAmount))),
            onHoldBalance: toDbDecimalString(d(wallet.onHoldBalance).plus(d(order.sellerNetAmount))),
          },
        });
      }
      return dispute;
    });
  }

  @Get('admin/disputes')
  @RequirePermissions('dispute:case:resolve')
  listAdminDisputes() {
    return this.prisma.dispute.findMany({
      include: {
        sellerOrder: { select: { orderNumber: true, grandTotal: true, status: true } },
        seller: { select: { sellerCode: true, store: { select: { name: true } } } },
        openedBy: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('admin/disputes/:id/resolve')
  @RequirePermissions('dispute:case:resolve')
  async resolveDispute(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) disputeId: string,
    @Body(new ZodValidationPipe(resolveDisputeSchema)) body: z.infer<typeof resolveDisputeSchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      include: { sellerOrder: true },
    });
    if (!dispute) {
      throw new NotFoundException({ code: 'DISPUTE_NOT_FOUND', message: 'Dispute not found.' });
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.dispute.update({
        where: { id: disputeId },
        data: {
          status: 'RESOLVED',
          resolution: body.resolution,
          resolutionNote: body.resolutionNote,
          resolvedById: actor.id,
          resolvedAt: new Date(),
        },
      });
      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          tenantId: dispute.sellerId,
          action: 'dispute.resolved',
          entityType: 'Dispute',
          entityId: disputeId,
          afterJson: body,
          requestId: req.requestId,
        },
        tx,
      );
      return updated;
    });
  }

  @Get('notifications')
  listNotifications(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Patch('notifications/:id/read')
  markRead(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
  ) {
    return this.prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { readAt: new Date() },
    });
  }
}

// --- Phase 16 & 17: Calculators, Projects & I18N Region Config ---
const paintCalcSchema = z.object({
  areaSqft: z.coerce.number().positive().max(1_000_000),
  coats: z.coerce.number().int().min(1).max(5).default(2),
  coverageSqftPerLitre: z.coerce.number().positive().default(120),
  wastagePercent: z.coerce.number().min(0).max(50).default(10),
});

const tileCalcSchema = z.object({
  roomLengthFt: z.coerce.number().positive(),
  roomWidthFt: z.coerce.number().positive(),
  tileLengthFt: z.coerce.number().positive().default(2),
  tileWidthFt: z.coerce.number().positive().default(2),
  wastagePercent: z.coerce.number().min(0).max(40).default(10),
});

const brickCalcSchema = z.object({
  wallLengthFt: z.coerce.number().positive(),
  wallHeightFt: z.coerce.number().positive(),
  wallThicknessInches: z.enum(['4', '9']).default('9'),
  wastagePercent: z.coerce.number().min(0).max(30).default(5),
});

@Controller()
export class SmartToolsController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Post('calculators/paint')
  calculatePaint(@Body(new ZodValidationPipe(paintCalcSchema)) body: z.infer<typeof paintCalcSchema>) {
    const rawLitres = d(body.areaSqft).times(body.coats).div(body.coverageSqftPerLitre);
    const totalLitres = rawLitres.times(d(1).plus(d(body.wastagePercent).div(100)));
    return {
      disclaimer: 'Estimate only. Actual consumption varies with surface porosity and application method.',
      inputs: body,
      result: {
        baseLitres: roundDisplayMoney(rawLitres, 2),
        recommendedLitres: roundDisplayMoney(totalLitres, 2),
        suggestedBuckets20L: Math.ceil(totalLitres.div(20).toNumber()),
      },
    };
  }

  @Public()
  @Post('calculators/tiles')
  calculateTiles(@Body(new ZodValidationPipe(tileCalcSchema)) body: z.infer<typeof tileCalcSchema>) {
    const roomArea = d(body.roomLengthFt).times(body.roomWidthFt);
    const tileArea = d(body.tileLengthFt).times(body.tileWidthFt);
    const netTiles = roomArea.div(tileArea);
    const totalTiles = Math.ceil(netTiles.times(d(1).plus(d(body.wastagePercent).div(100))).toNumber());
    return {
      disclaimer: 'Estimate only. Add extra wastage for diagonal layouts or complex room cuts.',
      inputs: body,
      result: {
        roomAreaSqft: roundDisplayMoney(roomArea, 2),
        tileAreaSqft: roundDisplayMoney(tileArea, 2),
        netTiles: Math.ceil(netTiles.toNumber()),
        recommendedTilesWithWastage: totalTiles,
      },
    };
  }

  @Public()
  @Post('calculators/bricks')
  calculateBricks(@Body(new ZodValidationPipe(brickCalcSchema)) body: z.infer<typeof brickCalcSchema>) {
    const wallArea = d(body.wallLengthFt).times(body.wallHeightFt);
    const bricksPerSqft = body.wallThicknessInches === '9' ? d(10) : d(5);
    const netBricks = wallArea.times(bricksPerSqft);
    const totalBricks = Math.ceil(netBricks.times(d(1).plus(d(body.wastagePercent).div(100))).toNumber());
    const cementBagsEst = wallArea.times(body.wallThicknessInches === '9' ? d('0.03') : d('0.015'));
    return {
      disclaimer: 'Estimate only based on standard Nepal modular brick dimensions and 1:5 mortar assumption.',
      inputs: body,
      result: {
        wallAreaSqft: roundDisplayMoney(wallArea, 2),
        estimatedBricks: totalBricks,
        estimatedCementBags50kg: roundDisplayMoney(cementBagsEst, 1),
      },
    };
  }

  @Get('projects')
  listProjects(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.prisma.project.findMany({
      where: { ownerId: user.id },
      include: { items: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  @Post('projects')
  createProject(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createProjectSchema)) body: z.infer<typeof createProjectSchema>,
  ) {
    return this.prisma.project.create({
      data: {
        ownerId: user.id,
        name: body.name,
        location: body.location ?? null,
        budgetTarget: body.budgetTarget ? toDbDecimalString(body.budgetTarget) : null,
        notes: body.notes ?? null,
      },
    });
  }

  @Public()
  @Get('config/regions')
  async getRegionConfig() {
    const [countries, currencies, taxRules] = await Promise.all([
      this.prisma.countryConfig.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.currency.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.taxRule.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    ]);
    return { countries, currencies, taxRules };
  }
}
