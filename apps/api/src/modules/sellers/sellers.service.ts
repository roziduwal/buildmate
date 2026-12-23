import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLE_CODE } from '@buildmate/shared-constants';
import type { AuthenticatedUserSummary, SellerTenantContext } from '@buildmate/shared-types';
import {
  createBranchSchema,
  createPayoutAccountSchema,
  createSellerApplicationSchema,
  createWarehouseSchema,
  reviewKybSchema,
  updateStoreSchema,
  z,
} from '@buildmate/validation';
import { encryptSensitiveField } from '../../common/security/encryption.utils.js';
import { generateDocCode, slugify } from '../../common/utils/codes.utils.js';
import type { EnvConfig } from '../../config/env.schema.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { StorageService } from '../files/storage.service.js';

@Injectable()
export class SellersService {
  private readonly encryptionSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {
    this.encryptionSecret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
  }

  async createApplication(
    user: AuthenticatedUserSummary,
    input: z.infer<typeof createSellerApplicationSchema>,
    requestId?: string,
  ) {
    const slug = input.storeSlug ?? `${slugify(input.storeName)}-${generateDocCode('S').slice(-6).toLowerCase()}`;
    const existingStore = await this.prisma.store.findUnique({ where: { slug } });
    if (existingStore) {
      throw new ConflictException({
        code: 'STORE_SLUG_TAKEN',
        message: 'A store with this slug already exists.',
      });
    }

    const sellerOwnerRole = await this.prisma.role.findUniqueOrThrow({
      where: { code: ROLE_CODE.SELLER_OWNER },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          legalName: input.legalName,
          tradeName: input.tradeName ?? input.storeName,
          businessType: input.businessType,
          countryCode: input.countryCode,
          registrationNumber: input.registrationNumber ?? null,
          panNumber: input.panNumber,
          vatNumber: input.vatNumber ?? null,
          taxRegistrationType: input.taxRegistrationType,
          contactEmail: input.contactEmail,
          contactPhone: input.contactPhone,
          canSell: true,
          canSupply: input.alsoSupplier,
        },
      });

      const seller = await tx.seller.create({
        data: {
          organizationId: organization.id,
          sellerCode: generateDocCode('SEL'),
          businessType: input.businessType,
          status: 'DRAFT',
        },
      });

      await tx.store.create({
        data: {
          sellerId: seller.id,
          slug,
          name: input.storeName,
          contactEmail: input.contactEmail,
          contactPhone: input.contactPhone,
          isPublic: false,
        },
      });

      await tx.sellerMember.create({
        data: {
          sellerId: seller.id,
          userId: user.id,
          roleId: sellerOwnerRole.id,
          allBranches: true,
          status: 'ACTIVE',
        },
      });

      await tx.sellerWallet.create({
        data: { sellerId: seller.id, currencyCode: 'NPR' },
      });

      if (input.alsoSupplier) {
        const supRoleCode =
          input.businessType === 'MANUFACTURER'
            ? ROLE_CODE.MANUFACTURER
            : input.businessType === 'DISTRIBUTOR'
              ? ROLE_CODE.DISTRIBUTOR
              : ROLE_CODE.WHOLESALER;
        const supRole = await tx.role.findUniqueOrThrow({ where: { code: supRoleCode } });
        const supplier = await tx.supplier.create({
          data: {
            organizationId: organization.id,
            supplierCode: generateDocCode('SUP'),
            businessType: input.businessType,
            status: 'DRAFT',
          },
        });
        await tx.supplierMember.create({
          data: {
            supplierId: supplier.id,
            userId: user.id,
            roleId: supRole.id,
            status: 'ACTIVE',
          },
        });
      }

      await this.auditService.record(
        {
          actorId: user.id,
          actorRole: ROLE_CODE.SELLER_OWNER,
          tenantId: seller.id,
          action: 'seller.application_created',
          entityType: 'Seller',
          entityId: seller.id,
          afterJson: { sellerCode: seller.sellerCode, storeSlug: slug, businessType: input.businessType },
          requestId,
        },
        tx,
      );

      return tx.seller.findUniqueOrThrow({
        where: { id: seller.id },
        include: { organization: true, store: true },
      });
    });

    return created;
  }

  getMyApplications(userId: string) {
    return this.prisma.seller.findMany({
      where: {
        deletedAt: null,
        members: { some: { userId, status: 'ACTIVE' } },
      },
      include: {
        organization: {
          include: {
            verificationDocuments: {
              select: { id: true, docType: true, originalName: true, mimeType: true, sizeBytes: true, status: true, createdAt: true },
            },
          },
        },
        store: true,
        verifications: { orderBy: { submittedAt: 'desc' }, take: 5 },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async uploadVerificationDocument(
    tenant: SellerTenantContext,
    docType: string,
    file: { buffer: Buffer; originalname: string },
    requestId?: string,
  ) {
    const seller = await this.prisma.seller.findFirst({
      where: { id: tenant.sellerId, deletedAt: null },
      select: { id: true, organizationId: true },
    });
    if (!seller) {
      throw new NotFoundException({ code: 'SELLER_NOT_FOUND', message: 'Seller not found.' });
    }

    const stored = await this.storageService.savePrivateFile(
      `kyb/${seller.organizationId}`,
      file.buffer,
    );

    const doc = await this.prisma.verificationDocument.create({
      data: {
        organizationId: seller.organizationId,
        docType: docType.trim().slice(0, 64),
        storageKey: stored.storageKey,
        originalName: file.originalname.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 255),
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        checksumSha256: stored.checksumSha256,
        status: 'PENDING',
      },
      select: {
        id: true,
        docType: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        createdAt: true,
      },
    });

    await this.auditService.record({
      actorId: tenant.userId,
      actorRole: tenant.roleCode,
      tenantId: tenant.sellerId,
      action: 'kyb.document_uploaded',
      entityType: 'VerificationDocument',
      entityId: doc.id,
      afterJson: { docType: doc.docType, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes },
      requestId,
    });

    return doc;
  }

  async submitApplication(tenant: SellerTenantContext, requestId?: string) {
    const seller = await this.prisma.seller.findFirst({
      where: { id: tenant.sellerId, deletedAt: null },
    });
    if (!seller) {
      throw new NotFoundException({ code: 'SELLER_NOT_FOUND', message: 'Seller not found.' });
    }
    if (!['DRAFT', 'INFO_REQUESTED'].includes(seller.status)) {
      throw new BadRequestException({
        code: 'INVALID_APPLICATION_STATUS',
        message: `Application cannot be submitted from status ${seller.status}.`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.seller.update({
        where: { id: seller.id },
        data: { status: 'SUBMITTED' },
      });
      await tx.sellerVerification.create({
        data: { sellerId: seller.id, status: 'SUBMITTED', notes: 'Submitted by seller.' },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: 'kyb.seller_submitted',
          aggregateType: 'Seller',
          aggregateId: seller.id,
          payloadJson: { sellerCode: seller.sellerCode },
        },
      });
      await this.auditService.record(
        {
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          tenantId: tenant.sellerId,
          action: 'kyb.seller_submitted',
          entityType: 'Seller',
          entityId: seller.id,
          requestId,
        },
        tx,
      );
      return updated;
    });
  }

  async adminListSellers(params: { page: number; limit: number; status?: string }) {
    const where = {
      deletedAt: null,
      ...(params.status ? { status: params.status as 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'INFO_REQUESTED' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'REACTIVATED' } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.seller.findMany({
        where,
        include: {
          organization: {
            include: {
              verificationDocuments: {
                select: { id: true, docType: true, originalName: true, mimeType: true, sizeBytes: true, status: true, createdAt: true },
              },
            },
          },
          store: true,
          verifications: { orderBy: { submittedAt: 'desc' }, take: 5 },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.seller.count({ where }),
    ]);
    return { items, total };
  }

  async adminReviewSeller(
    actor: AuthenticatedUserSummary,
    sellerId: string,
    input: z.infer<typeof reviewKybSchema>,
    requestId?: string,
  ) {
    const seller = await this.prisma.seller.findFirst({ where: { id: sellerId, deletedAt: null } });
    if (!seller) {
      throw new NotFoundException({ code: 'SELLER_NOT_FOUND', message: 'Seller not found.' });
    }

    const now = new Date();
    const isNowApproved = input.decision === 'APPROVED' || input.decision === 'REACTIVATED';
    const nextStatus = input.decision === 'REACTIVATED' ? 'APPROVED' : input.decision;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.seller.update({
        where: { id: sellerId },
        data: {
          status: nextStatus,
          ...(isNowApproved ? { approvedAt: seller.approvedAt ?? now, suspendedAt: null } : {}),
          ...(input.decision === 'SUSPENDED' ? { suspendedAt: now } : {}),
        },
      });

      await tx.store.updateMany({
        where: { sellerId },
        data: { isPublic: isNowApproved },
      });

      await tx.sellerVerification.create({
        data: {
          sellerId,
          status: input.decision,
          reviewerId: actor.id,
          notes: input.notes ?? null,
          reviewedAt: now,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: `kyb.seller_${input.decision.toLowerCase()}`,
          aggregateType: 'Seller',
          aggregateId: sellerId,
          payloadJson: { decision: input.decision, notes: input.notes ?? null },
        },
      });

      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          tenantId: sellerId,
          action: 'kyb.seller_reviewed',
          entityType: 'Seller',
          entityId: sellerId,
          beforeJson: { status: seller.status },
          afterJson: { status: nextStatus, decision: input.decision, notes: input.notes ?? null },
          requestId,
        },
        tx,
      );

      return updated;
    });
  }

  async adminGetDocumentSignedUrl(
    actor: AuthenticatedUserSummary,
    documentId: string,
    requestId?: string,
  ) {
    const doc = await this.prisma.verificationDocument.findUnique({ where: { id: documentId } });
    if (!doc) {
      throw new NotFoundException({ code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' });
    }

    const signed = this.storageService.createSignedDownloadUrl(doc.storageKey, 300);
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.roles[0] ?? null,
      action: 'kyb.document_signed_url_issued',
      entityType: 'VerificationDocument',
      entityId: documentId,
      requestId,
    });
    return { documentId, originalName: doc.originalName, mimeType: doc.mimeType, ...signed };
  }

  getMyStore(tenant: SellerTenantContext) {
    return this.prisma.store.findUniqueOrThrow({ where: { sellerId: tenant.sellerId } });
  }

  async updateMyStore(
    tenant: SellerTenantContext,
    input: z.infer<typeof updateStoreSchema>,
    requestId?: string,
  ) {
    if (input.isPublic === true) {
      const seller = await this.prisma.seller.findUniqueOrThrow({ where: { id: tenant.sellerId } });
      if (seller.status !== 'APPROVED') {
        throw new BadRequestException({
          code: 'SELLER_NOT_APPROVED',
          message: 'Only approved sellers can publish a public storefront.',
        });
      }
    }

    const updated = await this.prisma.store.update({
      where: { sellerId: tenant.sellerId },
      data: input,
    });
    await this.auditService.record({
      actorId: tenant.userId,
      actorRole: tenant.roleCode,
      tenantId: tenant.sellerId,
      action: 'seller.store_updated',
      entityType: 'Store',
      entityId: updated.id,
      afterJson: input,
      requestId,
    });
    return updated;
  }

  listBranches(tenant: SellerTenantContext) {
    return this.prisma.branch.findMany({
      where: { sellerId: tenant.sellerId, deletedAt: null },
      include: { address: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createBranch(
    tenant: SellerTenantContext,
    input: z.infer<typeof createBranchSchema>,
    requestId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const address = await tx.address.create({
        data: {
          ownerType: 'BRANCH',
          ownerId: tenant.sellerId,
          ...input.address,
        },
      });
      const branch = await tx.branch.create({
        data: {
          sellerId: tenant.sellerId,
          code: input.code.toUpperCase(),
          name: input.name,
          phone: input.phone ?? null,
          pickupEnabled: input.pickupEnabled,
          posEnabled: input.posEnabled,
          addressId: address.id,
        },
        include: { address: true },
      });
      await this.auditService.record(
        {
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          tenantId: tenant.sellerId,
          action: 'seller.branch_created',
          entityType: 'Branch',
          entityId: branch.id,
          afterJson: { code: branch.code, name: branch.name },
          requestId,
        },
        tx,
      );
      return branch;
    });
  }

  listWarehouses(tenant: SellerTenantContext) {
    return this.prisma.warehouse.findMany({
      where: { sellerId: tenant.sellerId, deletedAt: null },
      include: { address: true, branch: { select: { id: true, code: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createWarehouse(
    tenant: SellerTenantContext,
    input: z.infer<typeof createWarehouseSchema>,
    requestId?: string,
  ) {
    if (input.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: input.branchId, sellerId: tenant.sellerId, deletedAt: null },
      });
      if (!branch) {
        throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found.' });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const address = await tx.address.create({
        data: { ownerType: 'WAREHOUSE', ownerId: tenant.sellerId, ...input.address },
      });
      const warehouse = await tx.warehouse.create({
        data: {
          sellerId: tenant.sellerId,
          branchId: input.branchId ?? null,
          code: input.code.toUpperCase(),
          name: input.name,
          isSellableOnline: input.isSellableOnline,
          isDefault: input.isDefault,
          addressId: address.id,
        },
        include: { address: true },
      });
      await this.auditService.record(
        {
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          tenantId: tenant.sellerId,
          action: 'seller.warehouse_created',
          entityType: 'Warehouse',
          entityId: warehouse.id,
          afterJson: { code: warehouse.code, name: warehouse.name },
          requestId,
        },
        tx,
      );
      return warehouse;
    });
  }

  listPayoutAccounts(tenant: SellerTenantContext) {
    return this.prisma.payoutAccount.findMany({
      where: { sellerId: tenant.sellerId, deletedAt: null },
      select: {
        id: true,
        bankName: true,
        accountHolderName: true,
        accountLast4: true,
        branchName: true,
        routingOrSwiftCode: true,
        isPrimary: true,
        verifiedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addPayoutAccount(
    tenant: SellerTenantContext,
    input: z.infer<typeof createPayoutAccountSchema>,
    requestId?: string,
  ) {
    const encrypted = encryptSensitiveField(input.accountNumber, this.encryptionSecret);
    const last4 = input.accountNumber.slice(-4);

    const account = await this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.payoutAccount.updateMany({
          where: { sellerId: tenant.sellerId, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      const created = await tx.payoutAccount.create({
        data: {
          sellerId: tenant.sellerId,
          bankName: input.bankName,
          accountHolderName: input.accountHolderName,
          accountNumberEncrypted: encrypted,
          accountLast4: last4,
          branchName: input.branchName ?? null,
          routingOrSwiftCode: input.routingOrSwiftCode ?? null,
          isPrimary: input.isPrimary,
        },
        select: {
          id: true,
          bankName: true,
          accountHolderName: true,
          accountLast4: true,
          branchName: true,
          isPrimary: true,
          createdAt: true,
        },
      });
      await this.auditService.record(
        {
          actorId: tenant.userId,
          actorRole: tenant.roleCode,
          tenantId: tenant.sellerId,
          action: 'seller.payout_account_added',
          entityType: 'PayoutAccount',
          entityId: created.id,
          afterJson: { bankName: created.bankName, accountLast4: last4 },
          requestId,
        },
        tx,
      );
      return created;
    });

    return account;
  }
}
