// apps/backend-api/src/membership/membership.controller.ts
import 'multer';
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Req,
  Param,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MembershipService } from './membership.service';
import { SubscribeDto, PlanDto } from './dto/membership.dto';
import { OwnerBody, OwnerParam, Roles } from '../auth/access.decorators';

@Controller('membership')
export class MembershipController {
  constructor(private readonly membershipService: MembershipService) {}

  // =========================================================
  // 🤖 ENDPOINTS DE ATLAS Y TICKETS DE MEMBRESÍA (SOPORTE)
  // =========================================================

  @OwnerBody('uid')
  @Post('atlas-chat')
  async chatWithAtlas(@Body() body: any) {
    return await this.membershipService.chatWithAtlasMembresia(body);
  }

  @OwnerBody('uid')
  @Post('tickets/create')
  async createMembershipTicket(@Body() body: any) {
    return await this.membershipService.createMembershipSupportTicket(body);
  }

  @Post('tickets/medical-freeze')
  @UseInterceptors(FileInterceptor('archivo'))
  async createMedicalFreezeTicket(
    @Req() req: { user: { uid: string } },
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
  ) {
    return await this.membershipService.createMedicalFreezeTicket(
      { ...body, uid: req.user.uid },
      file,
    );
  }

  @OwnerParam('uid')
  @Get('tickets/user/:uid')
  async getUserTickets(@Param('uid') uid: string) {
    return await this.membershipService.getUserMembershipTickets(uid);
  }

  @Roles('admin')
  @Get('admin/tickets')
  async getAdminMembershipTickets() {
    return await this.membershipService.getAllMembershipTicketsForAdmin();
  }

  @Roles('admin')
  @Post('admin/tickets/:ticketId/respond')
  async respondMembershipTicket(
    @Param('ticketId') ticketId: string,
    @Body()
    body: {
      estadoTicket: 'EN_TRAMITE' | 'CITADO_SEDE' | 'RESUELTO_ONLINE';
      respuesta: string;
      applySystemChanges?: boolean;
    },
  ) {
    return await this.membershipService.respondAndProcessMembershipTicket(
      ticketId,
      body,
    );
  }

  // =========================================================
  // 📋 ENDPOINTS DE PLANES Y GESTIÓN DE MEMBRESÍAS
  // =========================================================

  @Roles('admin')
  @Get('admin/users-with-plans')
  async getUsersWithPlans() {
    return await this.membershipService.getUsersWithPlans();
  }

  @OwnerBody('uid')
  @Post('admin/remove-user-plan')
  async removeUserPlan(
    @Body()
    body: {
      uid: string;
      motivoBaja?: string;
      feedback?: string;
      sedeActual?: string;
    },
  ) {
    return await this.membershipService.removeUserPlan(body.uid, {
      motivoBaja: body.motivoBaja,
      feedback: body.feedback,
      sedeActual: body.sedeActual,
    });
  }

  @Roles('admin')
  @Post('admin/create-plan')
  async createPlan(@Body() body: PlanDto) {
    return await this.membershipService.createPlan(body);
  }

  @Roles('admin')
  @Delete('admin/plan/:id')
  async deletePlan(@Param('id') id: string) {
    return await this.membershipService.deletePlan(id);
  }

  @Roles('admin')
  @Post('admin/assign-plan')
  async assignPlan(
    @Body() body: { uid: string; planId: string; planName: string },
  ) {
    return await this.membershipService.assignPlanToUser(
      body.uid,
      body.planId,
      body.planName,
    );
  }

  @Roles('admin')
  @Post('admin/renew-manual')
  async renewManual(@Body('uid') uid: string) {
    return await this.membershipService.renewUserPlanManual(uid);
  }

  @Roles('admin')
  @Get('admin/count-active-plans')
  async countActivePlans() {
    return await this.membershipService.countUsersWithPlans();
  }

  @Roles('admin')
  @Post('subscribe')
  async subscribe(@Body() body: SubscribeDto) {
    return await this.membershipService.subscribeUser(body);
  }

  @Roles('admin')
  @Put('plan/:id')
  async updatePlan(@Param('id') id: string, @Body() body: Partial<PlanDto>) {
    return await this.membershipService.updatePlan(id, body);
  }

  @OwnerParam('uid')
  @Get(':uid')
  async getMembership(@Param('uid') uid: string) {
    return await this.membershipService.getMembershipData(uid);
  }
}