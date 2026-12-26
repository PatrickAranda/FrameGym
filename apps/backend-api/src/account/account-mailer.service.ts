import { Injectable, Logger } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import {
  emailVerifyLinkEmail,
  securityCodeEmail,
  securityNoticeEmail,
} from '../mail/mail-templates';

/** Oculta parte de un correo: pa****@gmail.com */
export const maskEmail = (email: string) => {
  const [user, domain] = String(email || '').split('@');
  if (!domain) return '***';
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}${'*'.repeat(Math.max(3, user.length - visible.length))}@${domain}`;
};

/** Correos de seguridad de Mi Cuenta. Usa el envío central de MailService. */
@Injectable()
export class AccountMailerService {
  private readonly logger = new Logger(AccountMailerService.name);

  constructor(private readonly mail: MailService) {}

  sendCode(to: string, code: string, reason: string, ttlMinutes: number) {
    return this.mail.send(securityCodeEmail({ code, reason, ttlMinutes }), {
      to,
    });
  }

  sendVerifyLink(to: string, link: string, ttlHours: number) {
    return this.mail.send(emailVerifyLinkEmail({ link, ttlHours }), { to });
  }

  sendNotice(to: string, title: string, message: string) {
    return this.mail
      .send(securityNoticeEmail({ title, message }), { to })
      .catch((e) =>
        this.logger.warn(
          `Aviso de seguridad no enviado: ${(e as Error)?.message}`,
        ),
      );
  }
}
