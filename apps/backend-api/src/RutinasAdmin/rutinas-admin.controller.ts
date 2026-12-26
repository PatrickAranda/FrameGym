import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { RutinasAdminService } from './rutinas-admin.service';

import {
  CreateRutinaDto,
  CreateRutinaRecomendadaDto,
  UpdateRutinaDto,
  UpdateRutinaRecomendadaDto,
  FrameBotRutinasDto,
} from './dto/rutinas-admin.dto';
import { Public } from '../auth/access.decorators';

@Controller()
export class RutinasAdminController {
  constructor(private readonly service: RutinasAdminService) {}

  // -------- AtlasMuscular --------
  @Public()
  @Get('atlasmuscular')
  async searchAtlas(
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.searchAtlasMuscular(search, limit ? Number(limit) : 20);
  }

  @Public()
  @Get('atlasmuscular/:id')
  async getAtlasById(@Param('id') id: string) {
    return this.service.getAtlasMuscularById(id);
  }

  // -------- Usuario: rutinas --------
  @Get('rutinas')
  async myRutinas(@Headers('authorization') authorization?: string) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.listMyRutinas(uid);
  }

  @Post('rutinas')
  async createRutina(
    @Headers('authorization') authorization: string,
    @Body() dto: CreateRutinaDto,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.createRutina(uid, dto);
  }

  @Put('rutinas/:id')
  async updateRutina(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() dto: UpdateRutinaDto,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.updateRutina(uid, id, dto);
  }

  @Delete('rutinas/:id')
  async deleteRutina(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    return this.service.deleteRutina(uid, id);
  }

  // -------- Admin: rutinas_recomendadas --------
  @Public()
  @Get('rutinas-admin/recomendadas')
  async listRecomendadas() {
    return this.service.listRecomendadas();
  }

  @Post('rutinas-admin/recomendadas')
  async createRecomendada(
    @Headers('authorization') authorization: string,
    @Body() dto: CreateRutinaRecomendadaDto,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    await this.service.assertAdminRole(uid);
    return this.service.createRecomendada(uid, dto);
  }

  @Put('rutinas-admin/recomendadas/:id')
  async updateRecomendada(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() dto: UpdateRutinaRecomendadaDto,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    await this.service.assertAdminRole(uid);
    return this.service.updateRecomendada(uid, id, dto);
  }

  @Delete('rutinas-admin/recomendadas/:id')
  async deleteRecomendada(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
  ) {
    const { uid } = await this.service.verifyUserFromBearer(authorization);
    await this.service.assertAdminRole(uid);
    return this.service.deleteRecomendada(id);
  }

  // -------- FrameBot: Asistente IA de Rutinas & WikiMuscle --------
  @Post('rutinas/framebot')
  async chatWithRutinasFrameBot(
    @Headers('authorization') authorization: string,
    @Body() dto: FrameBotRutinasDto,
  ) {
    const { uid, decoded } = await this.service.verifyUserFromBearer(authorization);
    const userEmail = decoded.email || '';
    return this.service.chatWithRutinasFrameBot(uid, userEmail, dto);
  }
}