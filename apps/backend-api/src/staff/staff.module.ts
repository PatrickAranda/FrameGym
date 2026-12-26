import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { StaffService } from './staff.service';
import { AuthModule } from '../auth/auth.module';
import { StaffController } from './staff.controller';

@Module({
  imports: [MailModule, AuthModule],
  controllers: [StaffController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}