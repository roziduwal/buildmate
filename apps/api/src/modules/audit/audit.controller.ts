import { Controller, Get, Query, Req } from '@nestjs/common';
import { paginationQuerySchema, uuidSchema, z } from '@buildmate/validation';
import {
  RequirePermissions,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AuditService } from './audit.service.js';

const auditQuerySchema = z.object({
  cursor: uuidSchema.optional(),
  limit: paginationQuerySchema.shape.limit,
  action: z.string().trim().max(120).optional(),
  tenantId: uuidSchema.optional(),
});

@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermissions('audit:log:read_all')
  async listAuditLogs(
    @Query(new ZodValidationPipe(auditQuerySchema)) query: z.infer<typeof auditQuerySchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    const result = await this.auditService.listAll(query);
    return {
      data: result.data,
      meta: {
        requestId: req.requestId ?? 'unknown',
        limit: query.limit,
        nextCursor: result.nextCursor,
        hasNextPage: result.hasNextPage,
      },
    };
  }
}
