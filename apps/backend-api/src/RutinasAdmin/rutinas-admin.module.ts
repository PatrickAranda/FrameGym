import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { RutinasAdminController } from './rutinas-admin.controller';
import { RutinasAdminService } from './rutinas-admin.service';

@Module({
  imports: [MailModule],
  controllers: [RutinasAdminController],
  providers: [RutinasAdminService],
  exports: [RutinasAdminService],
})
export class RutinasAdminModule {}
