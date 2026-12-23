import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import type { HealthStatusPayload } from '@buildmate/shared-types';
import { Public } from '../../common/decorators/auth.decorators.js';
import { PrismaService } from '../../database/prisma.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('live')
  getLiveness(): HealthStatusPayload {
    return {
      status: 'ok',
      service: 'buildmate-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  @Get('ready')
  async getReadiness(): Promise<HealthStatusPayload & { database: 'connected' }> {
    try {
      const ok = await this.prisma.ping();
      if (!ok) {
        throw new ServiceUnavailableException({
          code: 'DATABASE_NOT_CONFIGURED',
          message: 'DATABASE_URL is not configured.',
        });
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database readiness check failed.',
      });
    }

    return {
      status: 'ok',
      service: 'buildmate-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database: 'connected',
    };
  }
}
