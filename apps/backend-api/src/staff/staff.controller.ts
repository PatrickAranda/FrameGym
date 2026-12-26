import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { StaffService } from './staff.service';
import { OwnerBody, OwnerParam, Roles } from '../auth/access.decorators';

@Controller('staff')
@Roles('staff', 'admin')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  // 1. Resumen completo del Dashboard de Coach (KPIs, Clases próximas, Alumnos Advance y Chats)
  @OwnerParam('coachUid')
  @Get('dashboard/:coachUid')
  async getDashboard(@Param('coachUid') coachUid: string) {
    return this.staffService.getCoachDashboardData(coachUid);
  }

  // 2. Obtener clases y sesiones de la semana para el horario interactivo
  @OwnerParam('coachUid')
  @Get('schedule/:coachUid')
  async getSchedule(
    @Param('coachUid') coachUid: string,
    @Query('weekStart') weekStart?: string,
  ) {
    return this.staffService.getCoachSchedule(coachUid, weekStart);
  }

  // 3. Crear clase arrastrada al horario + Notificar por correo a usuarios de la misma sucursal
  @Post('classes')
  async createClass(
    @Body()
    body: {
      coachUid: string;
      type: string;
      title: string;
      date: string; // YYYY-MM-DD
      startTime: string; // HH:mm
      durationMinutes: number;
      maxSpots: number;
      room?: string;
    },
  ) {
    return this.staffService.createClassAndNotify(body);
  }

  // 4. Cancelar clase por motivo de fuerza mayor + Notificar por correo a la sucursal
  @OwnerBody('coachUid')
  @Post('classes/:classId/cancel')
  async cancelClass(
    @Param('classId') classId: string,
    @Body() body: { coachUid: string; reason: string },
  ) {
    return this.staffService.cancelClassAndNotify(classId, body.coachUid, body.reason);
  }

  // 5. Registrar/Actualizar asistencia de una clase
  @Patch('classes/:classId/attendance')
  async updateAttendance(
    @Param('classId') classId: string,
    @Body() body: { attendedCount: number; absentStudents?: string[] },
  ) {
    return this.staffService.updateClassAttendance(
      classId,
      body.attendedCount,
      body.absentStudents,
    );
  }

  // 8. Aceptar o modificar horario de una solicitud de sesión personal (Plan Advance)
  @Patch('sessions/:sessionId')
  async managePersonalSession(
    @Param('sessionId') sessionId: string,
    @Body()
    body: {
      coachUid: string;
      status: 'confirmed' | 'rescheduled' | 'cancelled';
      date: string;
      startTime: string;
      durationMinutes?: number;
      notes?: string;
    },
  ) {
    return this.staffService.respondToPersonalSession(sessionId, body);
  }
  @Post('classes/notify')
  async notifyNewClass(@Body() body: any) {
    return this.staffService.createClassAndNotify(body);
  }
}