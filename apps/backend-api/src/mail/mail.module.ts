import { Module } from '@nestjs/common';
import { MailService } from './mail.service';

/** Importa este módulo en cualquier módulo que necesite enviar correos. */
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
