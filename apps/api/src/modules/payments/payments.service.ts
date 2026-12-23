import { createHmac } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { constantTimeEqualHex } from '../../common/security/crypto.utils.js';
import { d, toDbDecimalString } from '../../common/utils/money.utils.js';
import type { EnvConfig } from '../../config/env.schema.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class PaymentsService {
  private readonly webhookSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
  ) {
    this.webhookSecret =
      this.configService.get('PAYBRIDGE_WEBHOOK_SECRET', { infer: true }) ?? '';
  }

  /**
   * Verifies raw-body HMAC-SHA256 webhook signature from PayBridgeNP.
   * NEVER trusts unverified client callbacks or mismatched amounts/currencies.
   */
  verifyPaybridgeSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
    if (!this.webhookSecret || this.webhookSecret.includes('CHANGE_ME')) {
      return false;
    }
    if (!signatureHeader) return false;
    const normalizedSig = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex')
      .toLowerCase();
    return constantTimeEqualHex(expected, normalizedSig);
  }

  async handlePaybridgeWebhook(
    rawBody: Buffer,
    signatureHeader: string | undefined,
    payload: {
      eventId?: string;
      type?: string;
      data?: {
        paymentId?: string;
        providerRef?: string;
        amount?: string | number;
        currency?: string;
      };
    },
  ) {
    if (!this.verifyPaybridgeSignature(rawBody, signatureHeader)) {
      throw new UnauthorizedException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'PayBridgeNP webhook signature verification failed.',
      });
    }

    const paymentId = payload.data?.paymentId;
    const providerRef = payload.data?.providerRef ?? payload.eventId;
    const amountRaw = payload.data?.amount;
    const currency = (payload.data?.currency ?? 'NPR').toUpperCase();

    if (!paymentId || !providerRef || amountRaw === undefined) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_PAYLOAD',
        message: 'Webhook payload missing paymentId, providerRef, or amount.',
      });
    }

    // Idempotent duplicate check
    const existingTx = await this.prisma.paymentTransaction.findUnique({
      where: {
        provider_providerRef_txType: {
          provider: 'PAYBRIDGE',
          providerRef,
          txType: 'WEBHOOK',
        },
      },
    });
    if (existingTx) {
      return { received: true, duplicate: true };
    }

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { purchase: { include: { sellerOrders: true } } },
      });
      if (!payment) {
        throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment not found.' });
      }

      const incomingAmount = d(amountRaw);
      const expectedAmount = d(payment.amount);
      if (!incomingAmount.eq(expectedAmount) || currency !== payment.currencyCode) {
        await tx.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            provider: 'PAYBRIDGE',
            providerRef,
            txType: 'WEBHOOK',
            amount: toDbDecimalString(incomingAmount),
            currencyCode: currency,
            status: 'AMOUNT_MISMATCH',
            signatureValid: true,
            rawRedactedPayloadJson: { type: payload.type, providerRef, mismatch: true },
          },
        });
        throw new BadRequestException({
          code: 'PAYMENT_AMOUNT_MISMATCH',
          message: 'Webhook amount or currency does not match payment obligation.',
        });
      }

      const isSucceeded = payload.type === 'payment.succeeded';
      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          provider: 'PAYBRIDGE',
          providerRef,
          txType: 'WEBHOOK',
          amount: toDbDecimalString(incomingAmount),
          currencyCode: currency,
          status: isSucceeded ? 'PAID' : 'FAILED',
          signatureValid: true,
          rawRedactedPayloadJson: { type: payload.type, providerRef },
        },
      });

      if (isSucceeded && payment.status !== 'PAID') {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'PAID', externalRef: providerRef, paidAt: new Date() },
        });
        await tx.purchase.update({
          where: { id: payment.purchaseId },
          data: { paymentStatus: 'PAID' },
        });
        for (const so of payment.purchase.sellerOrders) {
          if (so.status === 'PENDING') {
            await tx.sellerOrder.update({ where: { id: so.id }, data: { status: 'CONFIRMED' } });
            await tx.orderStatusHistory.create({
              data: {
                sellerOrderId: so.id,
                fromStatus: 'PENDING',
                toStatus: 'CONFIRMED',
                actorRole: 'SYSTEM_PAYBRIDGE',
                reason: `Payment verified via PayBridgeNP (${providerRef}).`,
              },
            });
            await tx.commissionRecord.create({
              data: {
                sellerId: so.sellerId,
                sellerOrderId: so.id,
                type: 'EARNED',
                baseAmount: so.itemsSubtotal,
                rateSnapshotJson: { source: 'ORDER_SNAPSHOT' },
                commissionAmount: so.commissionTotal,
                commissionTaxAmount: '0.0000',
                totalFee: so.commissionTotal,
              },
            });
          }
        }
      } else if (payload.type === 'payment.failed' && payment.status !== 'PAID') {
        await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
        await tx.purchase.update({
          where: { id: payment.purchaseId },
          data: { paymentStatus: 'FAILED' },
        });
      }

      return { received: true, duplicate: false };
    });
  }

  async processRefund(
    actor: AuthenticatedUserSummary,
    paymentId: string,
    sellerOrderId: string,
    amount: string,
    reason: string,
    requestId?: string,
  ) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status !== 'PAID') {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_REFUNDABLE',
        message: 'Only PAID payments can be refunded.',
      });
    }
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: sellerOrderId, purchaseId: payment.purchaseId },
    });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    const refundAmt = d(amount);
    if (refundAmt.lte(0) || refundAmt.gt(d(order.grandTotal))) {
      throw new ForbiddenException({
        code: 'INVALID_REFUND_AMOUNT',
        message: 'Refund amount must be positive and cannot exceed seller order total.',
      });
    }

    // Proportionate commission reversal using Decimal precision.
    const ratio = d(order.grandTotal).gt(0) ? refundAmt.div(d(order.grandTotal)) : d(0);
    const commissionReversed = d(order.commissionTotal).times(ratio);

    return this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.create({
        data: {
          paymentId,
          sellerOrderId,
          amount: toDbDecimalString(refundAmt),
          commissionReversed: toDbDecimalString(commissionReversed),
          reason,
          status: 'COMPLETED',
          approvedById: actor.id,
          completedAt: new Date(),
        },
      });

      await tx.commissionRecord.create({
        data: {
          sellerId: order.sellerId,
          sellerOrderId,
          type: 'REVERSED',
          baseAmount: toDbDecimalString(refundAmt),
          rateSnapshotJson: { ratio: ratio.toFixed(6) },
          commissionAmount: toDbDecimalString(commissionReversed.negated()),
          commissionTaxAmount: '0.0000',
          totalFee: toDbDecimalString(commissionReversed.negated()),
        },
      });

      const isFull = refundAmt.eq(d(order.grandTotal));
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: isFull ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
      });

      const sellerNetClawback = refundAmt.minus(commissionReversed);
      const wallet = await tx.sellerWallet.upsert({
        where: { sellerId: order.sellerId },
        update: {
          availableBalance: { decrement: toDbDecimalString(sellerNetClawback) },
          version: { increment: 1 },
        },
        create: {
          sellerId: order.sellerId,
          currencyCode: order.currencyCode,
          availableBalance: toDbDecimalString(sellerNetClawback.negated()),
        },
      });
      await tx.sellerLedgerEntry.create({
        data: {
          sellerId: order.sellerId,
          walletId: wallet.id,
          entryType: 'REFUND_CLAWBACK',
          bucket: 'AVAILABLE',
          amountDelta: toDbDecimalString(sellerNetClawback.negated()),
          referenceType: 'REFUND',
          referenceId: refund.id,
          notes: reason.slice(0, 255),
        },
      });

      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          tenantId: order.sellerId,
          action: 'finance.refund_completed',
          entityType: 'Refund',
          entityId: refund.id,
          afterJson: {
            amount: toDbDecimalString(refundAmt),
            commissionReversed: toDbDecimalString(commissionReversed),
          },
          requestId,
        },
        tx,
      );

      return refund;
    });
  }
}
