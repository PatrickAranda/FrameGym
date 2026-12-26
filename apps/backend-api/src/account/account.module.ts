import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';
import {
  AccountController,
  AccountPublicController,
} from './account.controller';
import { AccountService } from './account.service';
import { AccountSecurityService } from './account-security.service';
import { AccountAuditService } from './account-audit.service';
import { AccountMailerService } from './account-mailer.service';
import { AccountAuthGuard } from './account.guard';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [AuthModule, CloudinaryModule, MailModule],
  controllers: [AccountController, AccountPublicController],
  providers: [
    AccountService,
    AccountSecurityService,
    AccountAuditService,
    AccountMailerService,
    AccountAuthGuard,
  ],
})
export class AccountModule {}
