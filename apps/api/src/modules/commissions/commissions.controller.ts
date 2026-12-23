import { Body, Controller, Get, Post } from '@nestjs/common';
import { decimalStringSchema, uuidSchema, z } from '@buildmate/validation';
import { RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CommissionsService } from './commissions.service.js';

const createRuleSchema = z
  .object({
    code: z.string().trim().min(3).max(80),
    name: z.string().trim().min(3).max(140),
    scope: z.enum(['DEFAULT', 'CATEGORY', 'SELLER', 'SUBSCRIPTION']),
    categoryId: uuidSchema.optional(),
    sellerId: uuidSchema.optional(),
    calcType: z.enum(['PERCENT', 'FIXED', 'HYBRID']),
    percentRate: decimalStringSchema.default('0'),
    fixedAmount: decimalStringSchema.default('0'),
    priority: z.number().int().min(1).max(10000).default(100),
  })
  .strict();

@Controller('admin/commissions')
export class CommissionsController {
  constructor(private readonly commissionsService: CommissionsService) {}

  @Get()
  @RequirePermissions('finance:commission:manage')
  listRules() {
    return this.commissionsService.listRules();
  }

  @Post()
  @RequirePermissions('finance:commission:manage')
  createRule(@Body(new ZodValidationPipe(createRuleSchema)) body: z.infer<typeof createRuleSchema>) {
    return this.commissionsService.createRule(body);
  }
}
