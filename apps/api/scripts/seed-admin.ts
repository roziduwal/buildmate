import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { hashPassword } from '../src/common/security/crypto.utils.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

async function main(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const fullName = process.env.SEED_ADMIN_NAME?.trim() || 'BuildMate Super Admin';

  if (!email || !password) {
    console.log('[seed:admin] SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD not set; skipping.');
    return;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for seed:admin');
  }

  const pool = new Pool({ connectionString, max: 2 });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const superAdminRole = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
    if (!superAdminRole) {
      throw new Error('SUPER_ADMIN role not found; run pnpm db:seed first.');
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.upsert({
      where: { email },
      update: {
        fullName,
        passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
      create: {
        email,
        fullName,
        passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });

    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: superAdminRole.id,
        },
      },
      update: {},
      create: {
        userId: user.id,
        roleId: superAdminRole.id,
      },
    });

    console.log(`[seed:admin] Ensured SUPER_ADMIN user: ${email}`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('[seed:admin] Failed:', err);
  process.exit(1);
});
