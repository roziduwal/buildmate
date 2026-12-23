import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Body,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import PDFDocument from 'pdfkit';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import { createRfqSchema, submitQuoteSchema, uuidSchema, z } from '@buildmate/validation';
import {
  CurrentSellerTenant,
  CurrentUser,
  RequirePermissions,
  RequireSellerTenant,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { generateDocCode } from '../../common/utils/codes.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import { PrismaService } from '../../database/prisma.service.js';

@Controller()
export class QuotationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('rfqs')
  @RequirePermissions('rfq:request:create')
  async createRfq(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(createRfqSchema)) body: z.infer<typeof createRfqSchema>,
  ) {
    return this.prisma.quotationRequest.create({
      data: {
        rfqNumber: generateDocCode('RFQ'),
        buyerId: user.id,
        title: body.title,
        notes: body.notes ?? null,
        deliverySite: body.deliverySite ?? null,
        neededBy: body.neededBy ? new Date(body.neededBy) : null,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        status: 'OPEN',
        items: {
          create: body.items.map((item) => ({
            masterProductId: item.masterProductId ?? null,
            variantId: item.variantId ?? null,
            description: item.description,
            qty: toDbDecimalString(item.qty),
            unitCode: item.unitCode,
          })),
        },
        invites: {
          create: Array.from(new Set(body.invitedSellerIds)).map((sellerId) => ({ sellerId })),
        },
      },
      include: { items: true, invites: { include: { seller: { select: { id: true, sellerCode: true } } } } },
    });
  }

  @Get('rfqs')
  listBuyerRfqs(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.prisma.quotationRequest.findMany({
      where: { buyerId: user.id },
      include: {
        items: true,
        quotations: {
          include: {
            items: true,
            seller: { select: { id: true, sellerCode: true, store: { select: { name: true } } } },
          },
          orderBy: { grandTotal: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * STRICT BIDDER ISOLATION: Sellers only see RFQs they were invited to and ONLY their own quotes/messages!
   */
  @Get('seller/rfqs')
  @RequireSellerTenant()
  @RequirePermissions('rfq:quote:submit')
  listSellerRfqs(@CurrentSellerTenant() tenant: SellerTenantContext) {
    return this.prisma.quotationRequest.findMany({
      where: { invites: { some: { sellerId: tenant.sellerId } } },
      include: {
        items: true,
        quotations: {
          where: { sellerId: tenant.sellerId },
          include: { items: true, messages: { orderBy: { createdAt: 'asc' } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('seller/rfqs/:rfqId/quotes')
  @RequireSellerTenant()
  @RequirePermissions('rfq:quote:submit')
  async submitQuote(
    @CurrentSellerTenant() tenant: SellerTenantContext,
    @Param('rfqId', new ZodValidationPipe(uuidSchema)) rfqId: string,
    @Body(new ZodValidationPipe(submitQuoteSchema)) body: z.infer<typeof submitQuoteSchema>,
  ) {
    const invited = await this.prisma.quotationRequestInvite.findUnique({
      where: { rfqId_sellerId: { rfqId, sellerId: tenant.sellerId } },
    });
    if (!invited) {
      throw new NotFoundException({ code: 'RFQ_NOT_FOUND', message: 'RFQ not found.' });
    }

    const subtotal = body.items.reduce(
      (acc, i) => acc.plus(d(i.qty).times(d(i.unitPrice))),
      d(0),
    );
    const grandTotal = subtotal.plus(d(body.deliveryFee)).plus(d(body.taxTotal));
    const prevCount = await this.prisma.quotation.count({
      where: { rfqId, sellerId: tenant.sellerId },
    });

    const quote = await this.prisma.quotation.create({
      data: {
        quoteNumber: generateDocCode('QT'),
        rfqId,
        sellerId: tenant.sellerId,
        revisionNumber: prevCount + 1,
        currencyCode: 'NPR',
        subtotal: toDbDecimalString(subtotal),
        deliveryFee: toDbDecimalString(body.deliveryFee),
        taxTotal: toDbDecimalString(body.taxTotal),
        grandTotal: toDbDecimalString(grandTotal),
        validUntil: new Date(body.validUntil),
        paymentTerms: body.paymentTerms ?? null,
        notes: body.notes ?? null,
        status: prevCount > 0 ? 'REVISED' : 'SUBMITTED',
        items: {
          create: body.items.map((item) => ({
            offerId: item.offerId ?? null,
            description: item.description,
            qty: toDbDecimalString(item.qty),
            unitCode: item.unitCode,
            unitPrice: toDbDecimalString(item.unitPrice),
            lineTotal: toDbDecimalString(d(item.qty).times(d(item.unitPrice))),
          })),
        },
      },
      include: { items: true },
    });

    await this.prisma.quotationRequest.update({ where: { id: rfqId }, data: { status: 'QUOTED' } });
    return quote;
  }

  @Post('rfqs/quotes/:quoteId/accept')
  async acceptQuote(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Param('quoteId', new ZodValidationPipe(uuidSchema)) quoteId: string,
  ) {
    const quote = await this.prisma.quotation.findFirst({
      where: { id: quoteId, rfq: { buyerId: user.id } },
      include: { rfq: true },
    });
    if (!quote) {
      throw new NotFoundException({ code: 'QUOTE_NOT_FOUND', message: 'Quotation not found.' });
    }
    if (quote.validUntil < new Date()) {
      throw new BadRequestException({ code: 'QUOTE_EXPIRED', message: 'Quotation has expired.' });
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.quotation.updateMany({
        where: { rfqId: quote.rfqId, id: { not: quote.id } },
        data: { status: 'REJECTED' },
      });
      const accepted = await tx.quotation.update({
        where: { id: quote.id },
        data: { status: 'ACCEPTED' },
      });
      await tx.quotationRequest.update({
        where: { id: quote.rfqId },
        data: { status: 'ACCEPTED' },
      });
      return accepted;
    });
  }

  @Get('rfqs/quotes/:quoteId/pdf')
  async downloadQuotePdf(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Param('quoteId', new ZodValidationPipe(uuidSchema)) quoteId: string,
    @Res() res: Response,
  ) {
    const quote = await this.prisma.quotation.findFirst({
      where: {
        id: quoteId,
        OR: [
          { rfq: { buyerId: user.id } },
          { seller: { members: { some: { userId: user.id, status: 'ACTIVE' } } } },
        ],
      },
      include: {
        items: true,
        rfq: true,
        seller: { include: { store: true, organization: true } },
      },
    });
    if (!quote) {
      throw new NotFoundException({ code: 'QUOTE_NOT_FOUND', message: 'Quotation not found.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${quote.quoteNumber}.pdf"`);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.fontSize(20).text('BuildMate Quotation', { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(11).text(`Quote No: ${quote.quoteNumber} (Rev ${quote.revisionNumber})`);
    doc.text(`RFQ: ${quote.rfq.rfqNumber} — ${quote.rfq.title}`);
    doc.text(`Seller: ${quote.seller.store?.name ?? quote.seller.organization.legalName}`);
    doc.text(`PAN/VAT: ${quote.seller.organization.panNumber ?? 'N/A'} (${quote.seller.organization.taxRegistrationType})`);
    doc.text(`Valid Until: ${quote.validUntil.toISOString().slice(0, 10)}`);
    doc.moveDown();
    doc.fontSize(12).text('Line Items', { underline: true });
    doc.moveDown(0.3);
    for (const item of quote.items) {
      doc
        .fontSize(10)
        .text(
          `${item.description} — ${item.qty.toString()} ${item.unitCode} × ${quote.currencyCode} ${item.unitPrice.toString()} = ${item.lineTotal.toString()}`,
        );
    }
    doc.moveDown();
    doc.fontSize(11).text(`Subtotal: ${quote.currencyCode} ${quote.subtotal.toString()}`);
    doc.text(`Delivery: ${quote.currencyCode} ${quote.deliveryFee.toString()}`);
    doc.text(`Tax: ${quote.currencyCode} ${quote.taxTotal.toString()}`);
    doc.fontSize(13).text(`Grand Total: ${quote.currencyCode} ${quote.grandTotal.toString()}`);
    doc.end();
  }
}
