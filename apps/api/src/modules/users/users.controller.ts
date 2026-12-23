import { Body, Controller, Get, Param, Patch, Query, Req } from '@nestjs/common';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import {
  paginationQuerySchema,
  updateProfileSchema,
  updateUserStatusSchema,
  uuidSchema,
  z,
  type UpdateProfileInput,
  type UpdateUserStatusInput,
} from '@buildmate/validation';
import {
  CurrentUser,
  RequirePermissions,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { UsersService } from './users.service.js';

const adminUsersQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED', 'DEACTIVATED'])
    .optional(),
  q: z.string().trim().max(120).optional(),
});

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('users/me')
  getMe(@CurrentUser() user: AuthenticatedUserSummary) {
    return this.usersService.getMyProfile(user.id);
  }

  @Patch('users/me')
  updateMe(
    @CurrentUser() user: AuthenticatedUserSummary,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.updateMyProfile(user.id, body, req.requestId);
  }

  @Get('admin/users')
  @RequirePermissions('admin:users:manage')
  async listUsers(
    @Query(new ZodValidationPipe(adminUsersQuerySchema))
    query: z.infer<typeof adminUsersQuerySchema>,
    @Req() req: AuthenticatedRequest,
  ) {
    const { items, total } = await this.usersService.listUsers(query);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      data: items,
      meta: {
        requestId: req.requestId ?? 'unknown',
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
      },
    };
  }

  @Patch('admin/users/:id/status')
  @RequirePermissions('admin:users:manage')
  updateStatus(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(updateUserStatusSchema)) body: UpdateUserStatusInput,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.updateUserStatus(actor, id, body, req.requestId);
  }
}
