import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { EnvConfig } from '../config/env.schema.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: Pool;
  private readonly hasDatabaseUrl: boolean;

  constructor(configService: ConfigService<EnvConfig, true>) {
    const connectionString = configService.get('DATABASE_URL', { infer: true });
    const poolMax = configService.get('DB_POOL_MAX', { infer: true });
    const connectionTimeoutMillis = configService.get('DB_CONNECTION_TIMEOUT_MS', { infer: true });

    const pool = new Pool({
      connectionString,
      max: poolMax,
      connectionTimeoutMillis,
      idleTimeoutMillis: 30000,
    });

    const adapter = new PrismaPg(pool);
    super({ adapter });

    this.pool = pool;
    this.hasDatabaseUrl = typeof connectionString === 'string' && connectionString.trim().length > 0;
  }

  async onModuleInit(): Promise<void> {
    if (!this.hasDatabaseUrl) {
      this.logger.warn('DATABASE_URL is not set; skipping eager database connection.');
      return;
    }

    await this.$connect();
    this.logger.log('Connected to PostgreSQL via Prisma ORM 7 (@prisma/adapter-pg).');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }

  async ping(): Promise<boolean> {
    if (!this.hasDatabaseUrl) {
      return false;
    }

    await this.$queryRaw`SELECT 1`;
    return true;
  }
}
