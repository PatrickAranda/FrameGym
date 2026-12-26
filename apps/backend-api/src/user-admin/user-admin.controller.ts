// apps/backend-api/src/user-admin/user-admin.controller.ts

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { UserAdminService } from './user-admin.service';
import { Roles } from '../auth/access.decorators';

@Controller('user-admin')
@Roles('admin')
export class UserAdminController {
  constructor(private readonly userAdminService: UserAdminService) {}

  @Get()
  async getAll() {
    return this.userAdminService.getAllUsers();
  }

  @Get('metrics')
  async getUserMetrics(@Query('period') period: string = '30d') {
    return this.userAdminService.getUserMetrics(period);
  }

  @Get('catalogs')
  async getFilterCatalogs() {
    return this.userAdminService.getFilterCatalogs();
  }

  @Get('activity')
  async getRecentActivity() {
    return this.userAdminService.getRecentActivity();
  }

  @Post('toggle-status')
  async toggleStatus(@Body() body: { uid: string; currentState?: string }) {
    return this.userAdminService.toggleUserStatus(body.uid, body.currentState);
  }

  @Patch(':uid/role')
  async updateRole(
    @Param('uid') uid: string,
    @Body() body: { role: 'admin' | 'usuario' | 'socio' | 'staff' },
  ) {
    return this.userAdminService.updateUserRole(uid, body.role);
  }

  @Patch(':uid')
  async updateUserDetails(@Param('uid') uid: string, @Body() body: any) {
    return this.userAdminService.updateUserDetails(uid, body);
  }

  @Delete(':uid')
  async deleteUser(@Param('uid') uid: string) {
    return this.userAdminService.deleteUser(uid);
  }
}