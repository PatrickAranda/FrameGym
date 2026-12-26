// En: apps/backend-api/src/auth/auth.controller.ts


import { Controller, Post, Body, Get, UseGuards, Req } from '@nestjs/common'; // Se añaden Get, UseGuards y Req
import { AuthService } from './auth.service';
import { CreateAuthDto } from './dto/create-auth.dto';
import { AuthGuard } from './auth.guard'; // Asegúrate de que este guard exista
import { Public } from './access.decorators';


@Controller('auth') // La ruta base será /auth
export class AuthController {
  constructor(private readonly authService: AuthService) {}


  // Esta es la ruta para REGISTRAR
  // Será un POST a /auth/register
  @Public()
  @Post('register')
  create(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.create(createAuthDto);
  }

  // Recuperar contraseña: el backend genera el enlace de Firebase y lo envía
  // con la plantilla de FrameGym. POST /auth/password-reset { email }
  @Public()
  @Post('password-reset')
  requestPasswordReset(@Body() body: { email: string }) {
    return this.authService.requestPasswordReset(body?.email);
  }

  /** uid de la sesión. Lo usa el servicio de Atlas para validar el token. */
  @Get('session')
  getSession(@Req() req: { user: { uid: string } }) {
    return { uid: req.user.uid };
  }

  // --- NUEVO MÉTODO AÑADIDO ---
  // Esta es la ruta para obtener el PERFIL
  // Será un GET a /auth/profile
  @UseGuards(AuthGuard) // Esta línea protege la ruta
  @Get('profile')
  async getProfile(@Req() req) {
    // El AuthGuard se encarga de verificar el token de Firebase
    // y añade la información del usuario (incluyendo el uid) a la request.
    const firebaseUid = req.user.uid; 
    return this.authService.findUserByFirebaseUid(firebaseUid);
  }


  // (Más adelante, aquí pondremos la ruta para LOGIN)
  // @Post('login')
  // login(@Body() loginDto: any) {
  //   return this.authService.login(loginDto);
  // }
}