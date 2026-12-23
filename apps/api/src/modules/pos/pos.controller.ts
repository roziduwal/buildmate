import { BadRequestException, Controller, Get, Param, Post, Body, Req } from '@nestjs/common';
import type { SellerTenantContext } from '@buildmate/shared-types';
import { createPosSaleSchema, decimalStringSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  RequirePermissions,
  RequireSellerTenant,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { InventoryService } from '../inventory/inventory.service.js';

const createRegisterSchema = z
  .object({
    branchId: uuidSchema,
    warehouseId: uuidSchema,
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(120),
  })
  .strict();

const openShiftSchema = z.object({ registerId: uuidSchema, openingCash: decimalStringSchema }).strict();
const closeShiftSchema = z.object({ countedCash: decimalStringSchema }).strict();

@Controller('seller/pos')
@RequireSellerTenant()
export class PosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
  ) {}

  @Post('registers')
  @RequirePermissions('seller:branch:manage')
  async createRegister(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createRegisterSchema)) body: z.infer<typeof createRegisterSchema>,
  ) {
    return this.prisma.posRegister.create({
      data: {
        sellerId: tenant.sellerId,
        branchId: body.branchId,
        warehouseId: body.warehouseId,
        code: body.code.toUpperCase(),
        name: body.name,
      },
    });
  }

  @Get('registers')
  @RequirePermissions('pos:shift:open_close')
  listRegisters(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.prisma.posRegister.findMany({
      where: { sellerId: tenant.sellerId, isActive: true },
      include: { branch: { select: { name: true } }, warehouse: { select: { name: true } } },
    });
  }

  @Post('shifts/open')
  @RequirePermissions('pos:shift:open_close')
  async openShift(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(openShiftSchema)) body: z.infer<typeof openShiftSchema>,
  ) {
    const reg = await this.prisma.posRegister.findFirst({
      where: { id: body.registerId, sellerId: tenant.sellerId, isActive: true },
    });
    if (!reg) {
      throw new BadRequestException({ code: 'REGISTER_NOT_FOUND', message: 'POS register not found.' });
    }
    return this.prisma.posShift.create({
      data: {
        sellerId: tenant.sellerId,
        registerId: reg.id,
        staffId: tenant.userId,
        openingCash: toDbDecimalString(body.openingCash),
        expectedCash: toDbDecimalString(body.openingCash),
        status: 'OPEN',
      },
    });
  }

  @Post('shifts/:id/close')
  @RequirePermissions('pos:shift:open_close')
  async closeShift(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('id', new ZodValidationPipe(uuidSchema)) shiftId: string,
    @Body(new ZodValidationPipe(closeShiftSchema)) body: z.infer<typeof closeShiftSchema>,
  ) {
    const shift = await this.prisma.posShift.findFirst({
      where: { id: shiftId, sellerId: tenant.sellerId, status: 'OPEN' },
    });
    if (!shift) {
      throw new BadRequestException({ code: 'SHIFT_NOT_FOUND', message: 'Open POS shift not found.' });
    }
    const variance = d(body.countedCash).minus(d(shift.expectedCash));
    return this.prisma.posShift.update({
      where: { id: shiftId },
      data: {
        countedCash: toDbDecimalString(body.countedCash),
        variance: toDbDecimalString(variance),
        status: 'CLOSED',
        closedAt: new Date(),
      },
    });
  }

  @Post('sales')
  @RequirePermissions('pos:sale:create')
  async createSale(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Body(new ZodValidationPipe(createPosSaleSchema)) body: z.infer<typeof createPosSaleSchema>,
    @Req() _req: AuthenticatedRequest,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const shift = await tx.posShift.findFirst({
        where: { id: body.shiftId, sellerId: tenant.sellerId, status: 'OPEN' },
        include: { register: true },
      });
      if (!shift) {
        throw new BadRequestException({ code: 'SHIFT_NOT_OPEN', message: 'An open POS shift is required.' });
      }

      const subtotal = body.items.reduce(
        (acc, item) => acc.plus(d(item.qtyBase).times(d(item.unitPrice))),
        d(0),
      );
      const discount = d(body.discountTotal);
      const grandTotal = subtotal.minus(discount);
      const paidTotal = body.payments.reduce((acc, p) => acc.plus(d(p.amount)), d(0));
      if (paidTotal.lt(grandTotal)) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_PAYMENT',
          message: `Payments (${paidTotal.toFixed(2)}) must cover grand total (${grandTotal.toFixed(2)}).`,
        });
      }

      const sale = await tx.posSale.create({
        data: {
          receiptNumber: generateDocCode('POS'),
          sellerId: tenant.sellerId,
          branchId: shift.register.branchId,
          shiftId: shift.id,
          cashierId: tenant.userId,
          customerName: body.customerName ?? null,
          customerPhone: body.customerPhone ?? null,
          currencyCode: 'NPR',
          subtotal: toDbDecimalString(subtotal),
          discountTotal: toDbDecimalString(discount),
          taxTotal: '0.0000',
          grandTotal: toDbDecimalString(grandTotal),
          status: 'COMPLETED',
        },
      });

      // Sorted lock ordering to prevent deadlocks with concurrent online checkouts!
      const sortedItems = [...body.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const item of sortedItems) {
        const { unitCost } = await this.inventoryService.deductPosSaleForTx(tx, {
          sellerId: tenant.sellerId,
          warehouseId: shift.register.warehouseId,
          variantId: item.variantId,
          qtyBase: item.qtyBase,
          referenceId: sale.id,
          actorId: tenant.userId,
        });
        const variant = await tx.productVariant.findUnique({ where: { id: item.variantId } });
        await tx.posSaleItem.create({
          data: {
            posSaleId: sale.id,
            variantId: item.variantId,
            title: variant?.title ?? 'Hardware Item',
            qtyBase: toDbDecimalString(item.qtyBase),
            unitPrice: toDbDecimalString(item.unitPrice),
            unitCost,
            lineTotal: toDbDecimalString(d(item.qtyBase).times(d(item.unitPrice))),
          },
        });
      }

      await tx.posPayment.createMany({
        data: body.payments.map((p) => ({
          posSaleId: sale.id,
          method: p.method,
          amount: toDbDecimalString(p.amount),
          reference: p.reference ?? null,
        })),
      });

      const cashPaid = body.payments
        .filter((p) => p.method === 'CASH')
        .reduce((acc, p) => acc.plus(d(p.amount)), d(0));
      if (cashPaid.gt(0)) {
        await tx.posShift.update({
          where: { id: shift.id },
          data: { expectedCash: toDbDecimalString(d(shift.expectedCash).plus(cashPaid)) },
        });
      }

      return tx.posSale.findUniqueOrThrow({
        where: { id: sale.id },
        include: { items: true, payments: true },
      });
    });
  }

  @Get('sales')
  @RequirePermissions('pos:report:read')
  listSales(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.prisma.posSale.findMany({
      where: { sellerId: tenant.sellerId },
      include: { items: true, payments: true, cashier: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
