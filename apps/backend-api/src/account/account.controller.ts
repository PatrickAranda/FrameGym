import 'multer';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { AccountAuthGuard } from './account.guard';
import { Public, Roles } from '../auth/access.decorators';
import { AccountService } from './account.service';
import { requestMeta } from './account-audit.service';
import {
  ChangePasswordDto,
  DeleteAccountDto,
  StartEmailChangeDto,
  UpdateProfileDto,
  VerifyCodeDto,
  VerifyEmailLinkDto,
  VerifyPasswordDto,
} from './dto/account.dto';

type AuthedRequest = Request & { user: DecodedIdToken };

/** Cabecera con el permiso de re-verificación de un solo uso. */
const REAUTH_HEADER = 'x-reauth-token';

@Controller('account')
@UseGuards(AccountAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('me')
  me(@Req() req: AuthedRequest) {
    return this.account.getAccount(req.user.uid);
  }

  // ---- Verificación de identidad (devuelve un permiso de 5 min, un solo uso)

  @Post('verify/password')
  @HttpCode(200)
  verifyPassword(@Req() req: AuthedRequest, @Body() dto: VerifyPasswordDto) {
    return this.account.verifyPassword(
      req.user.uid,
      dto.password,
      requestMeta(req),
    );
  }

  @Post('verify/code/send')
  @HttpCode(200)
  sendCode(@Req() req: AuthedRequest) {
    return this.account.sendReauthCode(req.user.uid, requestMeta(req));
  }

  @Post('verify/code')
  @HttpCode(200)
  verifyCode(@Req() req: AuthedRequest, @Body() dto: VerifyCodeDto) {
    return this.account.verifyReauthCode(
      req.user.uid,
      dto.code,
      requestMeta(req),
    );
  }

  // ---- Código para entrar al panel de administración

  @Roles('admin')
  @Post('admin-access/send')
  @HttpCode(200)
  sendAdminAccessCode(@Req() req: AuthedRequest) {
    return this.account.sendAdminAccessCode(req.user.uid, requestMeta(req));
  }

  @Roles('admin')
  @Post('admin-access/verify')
  @HttpCode(200)
  verifyAdminAccessCode(@Req() req: AuthedRequest, @Body() dto: VerifyCodeDto) {
    return this.account.verifyAdminAccessCode(
      req.user.uid,
      dto.code,
      requestMeta(req),
    );
  }

  // ---- Verificar el correo actual (no cambia datos, no requiere step-up).
  // Se envía un enlace; se confirma en AccountPublicController (sin sesión).

  @Post('email/verify/send')
  @HttpCode(200)
  sendEmailVerify(@Req() req: AuthedRequest) {
    return this.account.sendEmailVerifyLink(req.user.uid, requestMeta(req));
  }

  // ---- Cambios

  @Post('photo')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  photo(@Req() req: AuthedRequest, @UploadedFile() file: Express.Multer.File) {
    return this.account.updatePhoto(req.user.uid, file, requestMeta(req));
  }

  @Patch('profile')
  updateProfile(
    @Req() req: AuthedRequest,
    @Headers(REAUTH_HEADER) reauth: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.account.updateProfile(
      req.user.uid,
      reauth,
      dto,
      requestMeta(req),
    );
  }

  @Post('email/start')
  @HttpCode(200)
  startEmail(
    @Req() req: AuthedRequest,
    @Headers(REAUTH_HEADER) reauth: string,
    @Body() dto: StartEmailChangeDto,
  ) {
    return this.account.startEmailChange(
      req.user.uid,
      reauth,
      dto.newEmail,
      requestMeta(req),
    );
  }

  @Post('email/confirm')
  @HttpCode(200)
  confirmEmail(@Req() req: AuthedRequest, @Body() dto: VerifyCodeDto) {
    return this.account.confirmEmailChange(
      req.user.uid,
      dto.code,
      requestMeta(req),
    );
  }

  @Post('password')
  @HttpCode(200)
  changePassword(
    @Req() req: AuthedRequest,
    @Headers(REAUTH_HEADER) reauth: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.account.changePassword(
      req.user.uid,
      reauth,
      dto.newPassword,
      requestMeta(req),
    );
  }

  @Post('delete')
  @HttpCode(200)
  deleteAccount(
    @Req() req: AuthedRequest,
    @Headers(REAUTH_HEADER) reauth: string,
    @Body() _dto: DeleteAccountDto,
  ) {
    return this.account.deleteAccount(req.user.uid, reauth, requestMeta(req));
  }
}

/**
 * Rutas de /account que se abren desde un correo, sin sesión iniciada.
 * Solo la confirmación del enlace "Verificar mi correo".
 */
@Public()
@Controller('account/public')
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class AccountPublicController {
  constructor(private readonly account: AccountService) {}

  @Post('email/verify')
  @HttpCode(200)
  confirmEmailVerify(@Req() req: Request, @Body() dto: VerifyEmailLinkDto) {
    return this.account.confirmEmailVerifyLink(
      dto.uid,
      dto.token,
      requestMeta(req),
    );
  }
}
