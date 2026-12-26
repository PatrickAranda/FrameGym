import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { UserService } from './user.service';
import { UpdateEmailDto } from './dto/update-email.dto';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/access.decorators';

@Controller('user')
@UseGuards(AuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Patch('email')
  async updateEmail(@Req() req, @Body() updateEmailDto: UpdateEmailDto) {
    const uid = req.user?.uid;
    if (!uid) {
      throw new BadRequestException('No se pudo obtener el UID autenticado del usuario.');
    }
    if (!updateEmailDto?.newEmail) {
      throw new BadRequestException('Correo electrónico no encontrado en la petición.');
    }
    // Solo se permite sincronizar Firestore con el correo ya verificado en Firebase Auth.
    // Los cambios reales de correo pasan por /account/email/* (con re-verificación).
    const tokenEmail = String(req.user?.email || '').toLowerCase();
    if (!tokenEmail || updateEmailDto.newEmail.trim().toLowerCase() !== tokenEmail) {
      throw new BadRequestException('El correo debe coincidir con el de tu sesión. Usa Mi Cuenta para cambiarlo.');
    }
    return this.userService.updateEmail(uid, tokenEmail);
  }

  // =========================================================================
  // ENDPOINTS DE USUARIO (/clases, Cupos máx 2/día, Chat y Sesiones 1 a 1)
  // =========================================================================

  @Get('classes-hub')
  async getUserClassesHub(@Req() req) {
    const uid = req.user?.uid;
    if (!uid) throw new BadRequestException('Usuario no autenticado.');
    return this.userService.getUserClassesAndChatHub(uid);
  }

  @Post('classes/:classId/enroll')
  async enrollInClass(@Req() req, @Param('classId') classId: string) {
    const uid = req.user?.uid;
    if (!uid) throw new BadRequestException('Usuario no autenticado.');
    return this.userService.enrollUserInClass(uid, classId);
  }

  @Post('classes/:classId/unenroll')
  async unenrollFromClass(@Req() req, @Param('classId') classId: string) {
    const uid = req.user?.uid;
    if (!uid) throw new BadRequestException('Usuario no autenticado.');
    return this.userService.unenrollUserFromClass(uid, classId);
  }

  @Post('chat/send')
  async sendUserMessageToCoach(
    @Req() req,
    @Body() body: { text?: string; imageUrl?: string },
  ) {
    const uid = req.user?.uid;
    if (!uid) throw new BadRequestException('Usuario no autenticado.');
    return this.userService.sendUserChatMessage(uid, body.text || '', body.imageUrl);
  }

  @Post('chat/read')
  async markUserChatAsRead(@Req() req) {
    const uid = req.user?.uid;
    if (!uid) throw new BadRequestException('Usuario no autenticado.');
    return this.userService.markMessagesReadByRole(uid, 'user');
  }

  @Post('chat/request-session')
  async requestSessionWithCoach(
    @Req() req,
    @Body()
    body: {
      requestedDate: string;
      requestedTime: string;
      durationMinutes?: number;
      objective?: string;
    },
  ) {
    const uid = req.user?.uid;
    if (!uid) throw new BadRequestException('Usuario no autenticado.');
    return this.userService.requestPersonalSession(uid, body);
  }

  // =========================================================================
  // ENDPOINTS DE STAFF / COACH (Dashboard, Monitor en Vivo, Asistencia y Chat)
  // =========================================================================

  @Roles('staff', 'admin')
  @Get('staff/dashboard')
  async getStaffDashboard(@Req() req) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.getCoachDashboardData(coachUid);
  }

  @Roles('staff', 'admin')
  @Post('staff/classes')
  async createStaffClass(@Req() req, @Body() body: any) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.createClassAndNotify(coachUid, body);
  }

  @Roles('staff', 'admin')
  @Post('staff/classes/:classId/start')
  async startStaffClass(@Req() req, @Param('classId') classId: string) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.startClassAndNotify(classId, coachUid);
  }

  @Roles('staff', 'admin')
  @Post('staff/classes/:classId/finish')
  async finishStaffClass(
    @Req() req,
    @Param('classId') classId: string,
    @Body()
    body: {
      presentStudentUids: string[];
      absentStudentUids: string[];
      isEmergency?: boolean;
      emergencyReason?: string;
    },
  ) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.finishClassAndSaveAttendance(classId, coachUid, body);
  }

  @Roles('staff', 'admin')
  @Post('staff/classes/:classId/cancel')
  async cancelStaffClass(
    @Req() req,
    @Param('classId') classId: string,
    @Body() body: { reason: string },
  ) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.cancelClassAndNotify(classId, coachUid, body.reason);
  }

  @Roles('staff', 'admin')
  @Get('staff/chats/:studentUid')
  async getStaffChatWithStudent(@Req() req, @Param('studentUid') studentUid: string) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.getChatHistory(coachUid, studentUid);
  }

  @Roles('staff', 'admin')
  @Post('staff/chats/send')
  async sendStaffMessageToStudent(
    @Req() req,
    @Body() body: { studentUid: string; text?: string; imageUrl?: string },
  ) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.sendCoachChatMessage(
      coachUid,
      body.studentUid,
      body.text || '',
      body.imageUrl,
    );
  }

@Roles('staff', 'admin')
@Post('staff/sessions/respond')
  async respondToSessionRequest(
    @Req() req,
    @Body()
    body: {
      requestId?: string;
      studentUid: string;
      studentName?: string;
      status: 'confirmed' | 'rejected';
      date: string;
      startTime: string;
      durationMinutes?: number;
      notes?: string;
      coachComment?: string;
    },
  ) {
    const coachUid = req.user?.uid;
    if (!coachUid) throw new BadRequestException('Coach no autenticado.');
    return this.userService.respondToPersonalSession(coachUid, body);
  }
}