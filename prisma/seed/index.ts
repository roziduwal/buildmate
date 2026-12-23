import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../../apps/api/src/generated/prisma/client.js';
import {
  SEED_ATTRIBUTES,
  SEED_CATEGORY_ATTRIBUTES,
  SEED_CHILD_CATEGORIES,
  SEED_PARENT_CATEGORIES,
} from './data/catalogue.js';
import { SEED_PERMISSIONS, SEED_ROLE_PERMISSIONS, SEED_ROLES } from './data/rbac.js';
import {
  SEED_COUNTRIES,
  SEED_CURRENCIES,
  SEED_TAX_RULES,
  SEED_UNITS,
} from './data/regions.js';

function createSeedClient(): { prisma: PrismaClient; pool: Pool } {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error('DATABASE_URL is required to run prisma/seed/index.ts');
  }

  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
  });

  const adapter = new PrismaPg(pool);
  return { prisma: new PrismaClient({ adapter }), pool };
}

async function seedRbac(prisma: PrismaClient): Promise<void> {
  const permissionIdByCode = new Map<string, string>();
  for (const perm of SEED_PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { scope: perm.scope, domain: perm.domain, description: perm.description },
      create: perm,
    });
    permissionIdByCode.set(row.code, row.id);
  }

  const roleIdByCode = new Map<string, string>();
  for (const role of SEED_ROLES) {
    const row = await prisma.role.upsert({
      where: { code: role.code },
      update: { scope: role.scope, name: role.name, description: role.description, isSystem: true },
      create: { ...role, isSystem: true },
    });
    roleIdByCode.set(row.code, row.id);
  }

  const mappingRows: Array<{ roleId: string; permissionId: string }> = [];
  for (const [roleCode, permissionCodes] of Object.entries(SEED_ROLE_PERMISSIONS)) {
    const roleId = roleIdByCode.get(roleCode);
    if (!roleId) continue;

    for (const permCode of permissionCodes) {
      const permissionId = permissionIdByCode.get(permCode);
      if (!permissionId) {
        throw new Error(`Role "${roleCode}" references unknown permission "${permCode}"`);
      }
      mappingRows.push({ roleId, permissionId });
    }
  }

  await prisma.rolePermission.createMany({
    data: mappingRows,
    skipDuplicates: true,
  });

  console.log(
    `[seed] RBAC: ${SEED_ROLES.length} roles, ${SEED_PERMISSIONS.length} permissions, ${mappingRows.length} role-permission links`,
  );
}

async function seedRegions(prisma: PrismaClient): Promise<void> {
  for (const currency of SEED_CURRENCIES) {
    await prisma.currency.upsert({
      where: { code: currency.code },
      update: {
        name: currency.name,
        symbol: currency.symbol,
        minorUnitDigits: currency.minorUnitDigits,
        isActive: currency.isActive,
      },
      create: currency,
    });
  }

  for (const country of SEED_COUNTRIES) {
    await prisma.countryConfig.upsert({
      where: { code: country.code },
      update: {
        name: country.name,
        defaultCurrencyCode: country.defaultCurrencyCode,
        defaultLocale: country.defaultLocale,
        timezone: country.timezone,
        measurementSystem: country.measurementSystem,
        phoneCountryCode: country.phoneCountryCode,
        phoneRegex: country.phoneRegex,
        addressSchemaJson: country.addressSchemaJson,
        isActive: country.isActive,
      },
      create: country,
    });
  }

  for (const taxRule of SEED_TAX_RULES) {
    await prisma.taxRule.upsert({
      where: { code: taxRule.code },
      update: {
        name: taxRule.name,
        ratePercent: taxRule.ratePercent,
        description: taxRule.description,
        isDefault: taxRule.isDefault,
        isActive: taxRule.isActive,
      },
      create: taxRule,
    });
  }

  // Insert base units (canonicalUnitCode === null) before derived units to satisfy self-FK.
  const baseUnits = SEED_UNITS.filter((u) => u.canonicalUnitCode === null);
  const derivedUnits = SEED_UNITS.filter((u) => u.canonicalUnitCode !== null);

  for (const unit of [...baseUnits, ...derivedUnits]) {
    await prisma.unitOfMeasure.upsert({
      where: { code: unit.code },
      update: {
        name: unit.name,
        symbol: unit.symbol,
        dimension: unit.dimension,
        system: unit.system,
        canonicalUnitCode: unit.canonicalUnitCode,
        toCanonicalFactor: unit.toCanonicalFactor,
        allowsFractional: unit.allowsFractional,
        isActive: true,
      },
      create: { ...unit, isActive: true },
    });
  }

  console.log(
    `[seed] Regions: ${SEED_CURRENCIES.length} currencies, ${SEED_COUNTRIES.length} countries, ${SEED_TAX_RULES.length} tax rules, ${SEED_UNITS.length} units`,
  );
}

async function seedCatalogue(prisma: PrismaClient): Promise<void> {
  const categoryIdBySlug = new Map<string, string>();

  for (const cat of SEED_PARENT_CATEGORIES) {
    const row = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        sortOrder: cat.sortOrder,
        level: 0,
        path: `/${cat.slug}`,
        isActive: true,
      },
      create: {
        slug: cat.slug,
        name: cat.name,
        sortOrder: cat.sortOrder,
        level: 0,
        path: `/${cat.slug}`,
        isActive: true,
      },
    });
    categoryIdBySlug.set(row.slug, row.id);
  }

  for (const child of SEED_CHILD_CATEGORIES) {
    const parentId = categoryIdBySlug.get(child.parentSlug);
    if (!parentId) {
      throw new Error(`Child category "${child.slug}" references unknown parent "${child.parentSlug}"`);
    }
    const row = await prisma.category.upsert({
      where: { slug: child.slug },
      update: {
        parentId,
        name: child.name,
        sortOrder: child.sortOrder,
        level: 1,
        path: `/${child.parentSlug}/${child.slug}`,
        isActive: true,
      },
      create: {
        parentId,
        slug: child.slug,
        name: child.name,
        sortOrder: child.sortOrder,
        level: 1,
        path: `/${child.parentSlug}/${child.slug}`,
        isActive: true,
      },
    });
    categoryIdBySlug.set(row.slug, row.id);
  }

  const attributeIdByCode = new Map<string, string>();
  for (const attr of SEED_ATTRIBUTES) {
    const row = await prisma.productAttribute.upsert({
      where: { code: attr.code },
      update: {
        name: attr.name,
        dataType: attr.dataType,
        unitDimension: attr.unitDimension,
        isFilterable: attr.isFilterable,
        isSearchable: attr.isSearchable,
      },
      create: attr,
    });
    attributeIdByCode.set(row.code, row.id);
  }

  for (const binding of SEED_CATEGORY_ATTRIBUTES) {
    const categoryId = categoryIdBySlug.get(binding.categorySlug);
    const attributeId = attributeIdByCode.get(binding.attributeCode);
    if (!categoryId || !attributeId) {
      throw new Error(
        `Invalid CategoryAttribute binding: ${binding.categorySlug} -> ${binding.attributeCode}`,
      );
    }

    await prisma.categoryAttribute.upsert({
      where: {
        categoryId_attributeId: { categoryId, attributeId },
      },
      update: {
        isRequired: binding.isRequired,
        isVariantAxis: binding.isVariantAxis,
        sortOrder: binding.sortOrder,
        optionsJson: binding.optionsJson ?? undefined,
      },
      create: {
        categoryId,
        attributeId,
        isRequired: binding.isRequired,
        isVariantAxis: binding.isVariantAxis,
        sortOrder: binding.sortOrder,
        optionsJson: binding.optionsJson ?? undefined,
      },
    });
  }

  console.log(
    `[seed] Catalogue: ${SEED_PARENT_CATEGORIES.length} parent categories, ${SEED_CHILD_CATEGORIES.length} child categories, ${SEED_ATTRIBUTES.length} attributes, ${SEED_CATEGORY_ATTRIBUTES.length} bindings`,
  );
}

async function seedDefaultCommission(prisma: PrismaClient): Promise<void> {
  await prisma.commissionRule.upsert({
    where: { code: 'PLATFORM_DEFAULT_5PCT' },
    update: {},
    create: {
      code: 'PLATFORM_DEFAULT_5PCT',
      name: 'Platform Default Commission (5% — Admin Configurable)',
      scope: 'DEFAULT',
      currencyCode: 'NPR',
      calcType: 'PERCENT',
      percentRate: '5.0000',
      fixedAmount: '0.0000',
      priority: 1000,
      isActive: true,
    },
  });

  console.log('[seed] Finance: baseline platform commission rule ensured (admin-configurable)');
}

async function main(): Promise<void> {
  const { prisma, pool } = createSeedClient();
  try {
    console.log('[seed] Starting idempotent BuildMate seed...');
    await seedRbac(prisma);
    await seedRegions(prisma);
    await seedCatalogue(prisma);
    await seedDefaultCommission(prisma);
    console.log('[seed] Completed successfully.');
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('[seed] Failed:', error);
  process.exit(1);
});
