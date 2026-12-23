import { createHmac, randomUUID } from 'node:crypto';
import { VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';
import { ResponseEnvelopeInterceptor } from '../src/common/interceptors/response-envelope.interceptor.js';
import { requestIdMiddleware } from '../src/common/middleware/request-id.middleware.js';
import { hashPassword } from '../src/common/security/crypto.utils.js';
import { PrismaService } from '../src/database/prisma.service.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const TEST_WEBHOOK_SECRET = 'test_paybridge_webhook_secret_key_for_hmac_verification_only';

describe.skipIf(!hasDatabase)('BuildMate Full Marketplace QA & Isolation Suite', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const runId = randomUUID().slice(0, 8);

  let superToken = '';
  let sellerAToken = '';
  let sellerBToken = '';
  let buyerToken = '';
  let buyer2Token = '';

  let sellerAId = '';
  let sellerBId = '';
  let whAId = '';
  let whBId = '';
  let branchAId = '';
  let masterProductId = '';
  let variantId = '';
  let offerAId = '';
  let offerBId = '';
  let categoryId = '';
  let createdPurchaseId = '';
  let createdOrderAId = '';
  let createdOrderBId = '';
  let createdPaymentId = '';

  const address = {
    countryCode: 'NP',
    adminLevel1: 'Bagmati',
    adminLevel2: 'Kathmandu',
    adminLevel3: 'Kathmandu Metropolitan City',
    adminLevel4: '10',
    street: 'New Baneshwor Main Road',
    contactName: 'Site Manager',
    contactPhone: '+9779800000001',
  };

  async function createActiveUser(email: string, roleCode: string, fullName: string) {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
    const user = await prisma.user.create({
      data: {
        email,
        fullName,
        passwordHash: await hashPassword('StrongTestPass2026'),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: role.id } },
      },
    });
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'StrongTestPass2026' })
      .expect(200);
    return { user, token: loginRes.body.data.accessToken as string };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET ??= 'integration-test-jwt-secret-at-least-32-chars-long';
    process.env.PAYBRIDGE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
    process.env.COOKIE_SECURE = 'false';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.use(cookieParser());
    app.use(requestIdMiddleware);
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);

    superToken = (await createActiveUser(`sup-${runId}@bm.test`, 'SUPER_ADMIN', 'Super QA')).token;
    sellerAToken = (await createActiveUser(`sela-${runId}@bm.test`, 'INDIVIDUAL_CUSTOMER', 'Seller A')).token;
    sellerBToken = (await createActiveUser(`selb-${runId}@bm.test`, 'INDIVIDUAL_CUSTOMER', 'Seller B')).token;
    buyerToken = (await createActiveUser(`buy1-${runId}@bm.test`, 'CONTRACTOR', 'Buyer One')).token;
    buyer2Token = (await createActiveUser(`buy2-${runId}@bm.test`, 'INDIVIDUAL_CUSTOMER', 'Buyer Two')).token;

    const cat = await prisma.category.findUniqueOrThrow({ where: { slug: 'power-tools-and-machinery' } });
    categoryId = cat.id;

    // Seed master product via admin API
    const brandRes = await request(app.getHttpServer())
      .post('/api/v1/admin/brands')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ slug: `bosch-${runId}`, name: `Bosch QA ${runId}`, isVerified: true })
      .expect(201);

    const mpRes = await request(app.getHttpServer())
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        categoryId,
        brandId: brandRes.body.data.id,
        name: `Bosch Hammer Drill GSB 600 ${runId}`,
        modelNumber: `GSB-600-${runId}`,
        baseUnitCode: 'PIECE',
        description: 'Standardized heavy-duty hammer drill for construction QA.',
        variants: [{ title: 'GSB 600 600W Kit', barcode: `BC-${runId}` }],
        attributes: [{ attributeCode: 'wattage', valueNumber: '600' }],
      })
      .expect(201);

    masterProductId = mpRes.body.data.id;
    variantId = mpRes.body.data.variants[0].id;

    // Create Seller A (VAT_REGISTERED 13%) and Seller B (PAN_ONLY 0%)
    const appARes = await request(app.getHttpServer())
      .post('/api/v1/sellers/applications')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        legalName: `Patan Hardware Pvt Ltd ${runId}`,
        storeName: `Patan Hardware ${runId}`,
        businessType: 'RETAILER',
        panNumber: `PAN-A-${runId}`,
        taxRegistrationType: 'VAT_REGISTERED',
        contactEmail: `sela-${runId}@bm.test`,
        contactPhone: '+9779801111111',
      })
      .expect(201);
    sellerAId = appARes.body.data.id;

    const appBRes = await request(app.getHttpServer())
      .post('/api/v1/sellers/applications')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({
        legalName: `Lalitpur Tools Store ${runId}`,
        storeName: `Lalitpur Tools ${runId}`,
        businessType: 'RETAILER',
        panNumber: `PAN-B-${runId}`,
        taxRegistrationType: 'PAN_ONLY',
        contactEmail: `selb-${runId}@bm.test`,
        contactPhone: '+9779802222222',
      })
      .expect(201);
    sellerBId = appBRes.body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks unapproved sellers from publishing active offers, then allows after KYB approval', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/seller/offers')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({
        masterProductId,
        variantId,
        sellerSku: `SKU-A-${runId}`,
        unitPrice: '5000.00',
        sellingUnitCode: 'PIECE',
      })
      .expect(403);

    // Approve both sellers via admin KYB
    await request(app.getHttpServer())
      .post(`/api/v1/admin/sellers/${sellerAId}/review`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ decision: 'APPROVED', notes: 'Docs verified' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/sellers/${sellerBId}/review`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ decision: 'APPROVED', notes: 'Docs verified' })
      .expect(201);

    // Create branches & warehouses
    const brA = await request(app.getHttpServer())
      .post('/api/v1/seller/branches')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({ code: 'MAIN', name: 'Patan Main Branch', address })
      .expect(201);
    branchAId = brA.body.data.id;

    const wA = await request(app.getHttpServer())
      .post('/api/v1/seller/warehouses')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({ code: 'WH1', name: 'Patan Godown', branchId: branchAId, isDefault: true, address })
      .expect(201);
    whAId = wA.body.data.id;

    const wB = await request(app.getHttpServer())
      .post('/api/v1/seller/warehouses')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .set('x-active-seller-id', sellerBId)
      .send({ code: 'WH1', name: 'Lalitpur Godown', isDefault: true, address })
      .expect(201);
    whBId = wB.body.data.id;

    // Seed stock: Seller A = 10, Seller B = 10
    await request(app.getHttpServer())
      .post('/api/v1/seller/inventory/adjust')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({ warehouseId: whAId, variantId, movementType: 'OPENING_STOCK', qtyDeltaBase: '10', unitCost: '4000' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/seller/inventory/adjust')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .set('x-active-seller-id', sellerBId)
      .send({ warehouseId: whBId, variantId, movementType: 'OPENING_STOCK', qtyDeltaBase: '10', unitCost: '4200' })
      .expect(201);
  });

  it('allows multiple sellers on same MasterProduct with independent pricing & strict tenant isolation', async () => {
    const oA = await request(app.getHttpServer())
      .post('/api/v1/seller/offers')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({
        masterProductId,
        variantId,
        sellerSku: `SKU-A-${runId}`,
        unitPrice: '5000.00',
        sellingUnitCode: 'PIECE',
        warehouseIds: [whAId],
      })
      .expect(201);
    offerAId = oA.body.data.id;

    const oB = await request(app.getHttpServer())
      .post('/api/v1/seller/offers')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .set('x-active-seller-id', sellerBId)
      .send({
        masterProductId,
        variantId,
        sellerSku: `SKU-B-${runId}`,
        unitPrice: '5200.00',
        sellingUnitCode: 'PIECE',
        warehouseIds: [whBId],
      })
      .expect(201);
    offerBId = oB.body.data.id;

    // Verify Scenario 1: Seller A CANNOT access Seller B's inventory via forged header
    await request(app.getHttpServer())
      .get('/api/v1/seller/inventory/balances')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerBId)
      .expect(403);

    // Verify Seller A CANNOT update Seller B's offer (404 anti-enumeration)
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/offers/${offerBId}`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({ unitPrice: '1.00' })
      .expect(404);

    // Verify public product detail shows BOTH offers side by side
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/products/${masterProductId}`)
      .expect(200);
    expect(detail.body.data.offers.length).toBe(2);
    expect(detail.body.data.offers[0].unitPrice).toBe('5000');
    expect(detail.body.data.offers[1].unitPrice).toBe('5200');
  });

  it('executes commission precedence (Seller Override > Category > Default) & multi-seller split checkout', async () => {
    // Give Seller A a 2.5% override; Category = 8% (Seller B should get 8%!)
    await request(app.getHttpServer())
      .post('/api/v1/admin/commissions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        code: `CAT_PT_${runId}`,
        name: 'Power Tools 8%',
        scope: 'CATEGORY',
        categoryId,
        calcType: 'PERCENT',
        percentRate: '8.0000',
        priority: 10,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/admin/commissions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        code: `SEL_A_${runId}`,
        name: 'Seller A Promo 2.5%',
        scope: 'SELLER',
        sellerId: sellerAId,
        calcType: 'PERCENT',
        percentRate: '2.5000',
        priority: 5,
      })
      .expect(201);

    // Buyer adds 1x from Seller A (5000 + 13% VAT 650 = 5650) and 1x from Seller B (5200 + 0% = 5200)
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ sellerOfferId: offerAId, qtySellingUnit: '1' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ sellerOfferId: offerBId, qtySellingUnit: '1' })
      .expect(201);

    const coRes = await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('idempotency-key', `idem-${runId}`)
      .send({ paymentProvider: 'PAYBRIDGE', shippingAddress: address })
      .expect(201);

    createdPurchaseId = coRes.body.data.id;
    createdPaymentId = coRes.body.data.payments[0].id;
    expect(coRes.body.data.sellerOrders.length).toBe(2);
    expect(coRes.body.data.grandTotal).toBe('10850');

    const orderA = coRes.body.data.sellerOrders.find((o: { sellerId: string }) => o.sellerId === sellerAId);
    const orderB = coRes.body.data.sellerOrders.find((o: { sellerId: string }) => o.sellerId === sellerBId);
    createdOrderAId = orderA.id;
    createdOrderBId = orderB.id;

    // Exact commission math: Seller A = 2.5% of 5000 = 125; Seller B = 8% of 5200 = 416
    expect(orderA.commissionTotal).toBe('125');
    expect(orderB.commissionTotal).toBe('416');
    expect(orderA.taxTotal).toBe('650');
    expect(orderB.taxTotal).toBe('0');

    // Scenario 2: Seller A CANNOT view Seller B's order
    await request(app.getHttpServer())
      .get(`/api/v1/seller/orders/${createdOrderBId}`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .expect(404);
  });

  it('verifies PayBridgeNP HMAC-SHA256 webhook, blocks forged/mismatched payloads, and reverses commission on refund', async () => {
    const validPayload = JSON.stringify({
      eventId: `evt_${runId}`,
      type: 'payment.succeeded',
      data: {
        paymentId: createdPaymentId,
        providerRef: `pb_ref_${runId}`,
        amount: '10850.0000',
        currency: 'NPR',
      },
    });
    const validSig = createHmac('sha256', TEST_WEBHOOK_SECRET).update(validPayload).digest('hex');

    // Forged signature rejected
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/paybridge')
      .set('Content-Type', 'application/json')
      .set('x-paybridge-signature', 'deadbeef'.repeat(8))
      .send(validPayload)
      .expect(401);

    // Valid signature + mismatched amount rejected
    const badAmtPayload = JSON.stringify({
      eventId: `evt_bad_${runId}`,
      type: 'payment.succeeded',
      data: { paymentId: createdPaymentId, providerRef: `pb_bad_${runId}`, amount: '1.00', currency: 'NPR' },
    });
    const badAmtSig = createHmac('sha256', TEST_WEBHOOK_SECRET).update(badAmtPayload).digest('hex');
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/paybridge')
      .set('Content-Type', 'application/json')
      .set('x-paybridge-signature', badAmtSig)
      .send(badAmtPayload)
      .expect(400);

    // Valid webhook succeeds
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/paybridge')
      .set('Content-Type', 'application/json')
      .set('x-paybridge-signature', validSig)
      .send(validPayload)
      .expect(200);

    // Replay is idempotent
    const replay = await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/paybridge')
      .set('Content-Type', 'application/json')
      .set('x-paybridge-signature', validSig)
      .send(validPayload)
      .expect(200);
    expect(replay.body.data.duplicate).toBe(true);

    // Partial refund (50% of Seller A's order = 2825) reverses 50% of commission (62.50)
    const refRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${createdPaymentId}/refund`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ sellerOrderId: createdOrderAId, amount: '2825.00', reason: 'QA partial refund test' })
      .expect(201);
    expect(refRes.body.data.commissionReversed).toBe('62.5');
  });

  it('prevents overselling under concurrent online checkouts AND physical POS sales', async () => {
    // Set Seller B inventory to exact 3 available (onHand=4, reserved=1 from earlier checkout)
    await prisma.inventoryBalance.update({
      where: { warehouseId_variantId: { warehouseId: whBId, variantId } },
      data: { onHandQty: '4.0000', reservedQty: '1.0000', damagedQty: '0.0000' },
    });

    // Build 6 carts with qty=1 from Seller B using distinct buyers so all fire concurrently
    const racers: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { token } = await createActiveUser(`racer${i}-${runId}@bm.test`, 'INDIVIDUAL_CUSTOMER', `Racer ${i}`);
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ sellerOfferId: offerBId, qtySellingUnit: '1' })
        .expect(201);
      racers.push(token);
    }

    const results = await Promise.all(
      racers.map((token, idx) =>
        request(app.getHttpServer())
          .post('/api/v1/checkout')
          .set('Authorization', `Bearer ${token}`)
          .set('idempotency-key', `race-${runId}-${idx}`)
          .send({ paymentProvider: 'COD', shippingAddress: address }),
      ),
    );

    const successes = results.filter((r) => r.status === 201).length;
    const conflicts = results.filter((r) => r.status === 409).length;
    expect(successes).toBe(3);
    expect(conflicts).toBe(3);

    // Physical POS sale against Seller A (currently onHand=10, reserved=1 -> 9 available)
    const reg = await request(app.getHttpServer())
      .post('/api/v1/seller/pos/registers')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({ branchId: branchAId, warehouseId: whAId, code: 'REG1', name: 'Front Counter' })
      .expect(201);
    const shift = await request(app.getHttpServer())
      .post('/api/v1/seller/pos/shifts/open')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({ registerId: reg.body.data.id, openingCash: '2000' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/seller/pos/sales')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .send({
        shiftId: shift.body.data.id,
        items: [{ variantId, qtyBase: '8', unitPrice: '5000' }],
        payments: [{ method: 'CASH', amount: '40000' }],
      })
      .expect(201);

    // Now Seller A has only 1 unit left (10 - 1 reserved - 8 POS = 1). Online request for 2 MUST fail!
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ sellerOfferId: offerAId, qtySellingUnit: '2' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .set('idempotency-key', `pos-sync-${runId}`)
      .send({ paymentProvider: 'COD', shippingAddress: address })
      .expect(409);
  });

  it('enforces RFQ bidder isolation, private file magic-byte rejection, and deterministic calculators', async () => {
    const rfqRes = await request(app.getHttpServer())
      .post('/api/v1/rfqs')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        title: 'Commercial Site Bulk Drill Order',
        invitedSellerIds: [sellerAId, sellerBId],
        items: [{ masterProductId, variantId, description: 'Bosch GSB 600', qty: '50', unitCode: 'PIECE' }],
      })
      .expect(201);
    const rfqId = rfqRes.body.data.id;

    // Seller B submits confidential bid
    await request(app.getHttpServer())
      .post(`/api/v1/seller/rfqs/${rfqId}/quotes`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .set('x-active-seller-id', sellerBId)
      .send({
        validUntil: new Date(Date.now() + 86400_000).toISOString(),
        items: [{ description: 'Bosch GSB 600', qty: '50', unitCode: 'PIECE', unitPrice: '4500' }],
      })
      .expect(201);

    // Seller A MUST NOT see Seller B's bid!
    const sellerAView = await request(app.getHttpServer())
      .get('/api/v1/seller/rfqs')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .expect(200);
    const target = sellerAView.body.data.find((r: { id: string }) => r.id === rfqId);
    expect(target.quotations.length).toBe(0);

    // Fake renamed PDF (executable/script bytes) rejected by magic-byte check
    await request(app.getHttpServer())
      .post('/api/v1/seller/documents')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .set('x-active-seller-id', sellerAId)
      .field('docType', 'PAN')
      .attach('file', Buffer.from('<script>alert(1)</script>'), 'fake.pdf')
      .expect(400);

    // Paint calculator returns exact deterministic result + disclaimer
    const calcRes = await request(app.getHttpServer())
      .post('/api/v1/calculators/paint')
      .send({ areaSqft: 600, coats: 2, coverageSqftPerLitre: 120, wastagePercent: 10 })
      .expect(201);
    expect(calcRes.body.data.result.recommendedLitres).toBe('11.00');
    expect(calcRes.body.data.disclaimer).toContain('Estimate only');
  });

  it('rejects unpurchased review attempts and allows verified delivered purchase reviews', async () => {
    const orderItem = await prisma.orderItem.findFirstOrThrow({
      where: { sellerOrderId: createdOrderAId },
    });

    // Unpurchased buyer2 blocked
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ orderItemId: orderItem.id, productRating: 5, sellerRating: 5 })
      .expect(400);

    // Purchase still CONFIRMED (not delivered yet) -> blocked
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ orderItemId: orderItem.id, productRating: 5, sellerRating: 5 })
      .expect(400);

    // Mark Seller A order delivered through state machine
    await prisma.sellerOrder.update({ where: { id: createdOrderAId }, data: { status: 'DELIVERED' } });
    const rev = await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ orderItemId: orderItem.id, productRating: 5, sellerRating: 4, comment: 'Genuine drill.' })
      .expect(201);
    expect(rev.body.data.productRating).toBe(5);
    expect(createdPurchaseId).toBeTruthy();
  });
});
