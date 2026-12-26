import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Req,
} from '@nestjs/common';
import { SoporteService } from './soporte.service';
import type { CreateTicketDto } from './dto/create-ticket.dto';
import type { AnswerTicketDto } from './dto/answer-ticket.dto';
import { Roles } from '../auth/access.decorators';

@Controller('soporte')
export class SoporteController {
  constructor(private readonly soporteService: SoporteService) {}

  @Post()
  async create(@Req() req: any, @Body() createTicketDto: CreateTicketDto) {
    const uid = req.user.uid;
    const email = req.user.email || req.body.userEmail;

    return this.soporteService.create(uid, email, createTicketDto);
  }

  @Get('mis-tickets')
  async getMyTickets(@Req() req: any) {
    return this.soporteService.findAllByUser(req.user.uid);
  }

  @Roles('admin')
  @Get('admin/todos')
  async getAllTickets() {
    return this.soporteService.findAll();
  }

  @Roles('admin')
  @Patch(':id/responder')
  async respondTicket(
    @Param('id') id: string,
    @Body() answerDto: AnswerTicketDto,
  ) {
    return this.soporteService.respondTicket(id, answerDto.respuesta);
  }

  @Roles('admin')
  @Get('admin/maquinas')
  async getAllMachineReports() {
    return this.soporteService.findAllMachineReports();
  }

  @Roles('admin')
  @Patch('admin/maquinas/:id')
  async updateMachineReport(
    @Param('id') id: string,
    @Body()
    body: {
      estadoTicket?: string;
      respuestaAdmin?: string | null;
      maquinaId?: string;
      nuevoEstadoMaquina?: string;
    },
  ) {
    return this.soporteService.updateMachineReport(id, body);
  }
}