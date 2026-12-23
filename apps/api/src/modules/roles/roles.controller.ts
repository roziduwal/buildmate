import { Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import {
  updateRolePermissionsSchema,
  uuidSchema,
  type UpdateRolePermissionsInput,
} from '@buildmate/validation';
import {
  CurrentUser,
  RequirePermissions,
  type AuthenticatedRequest,
} from '../../common/decorators/auth.decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RolesService } from './roles.service.js';

@Controller('admin')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get('roles')
  @RequirePermissions('admin:roles:manage')
  listRoles() {
    return this.rolesService.listRoles();
  }

  @Get('permissions')
  @RequirePermissions('admin:roles:manage')
  listPermissions() {
    return this.rolesService.listPermissions();
  }

  @Put('roles/:id/permissions')
  @RequirePermissions('admin:roles:manage')
  replaceRolePermissions(
    @CurrentUser() actor: AuthenticatedUserSummary,
    @Param('id', new ZodValidationPipe(uuidSchema)) roleId: string,
    @Body(new ZodValidationPipe(updateRolePermissionsSchema)) body: UpdateRolePermissionsInput,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.rolesService.replaceRolePermissions(
      actor,
      roleId,
      body.permissionIds,
      req.requestId,
    );
  }
}
