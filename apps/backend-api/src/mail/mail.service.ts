import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Attachment } from 'nodemailer/lib/mailer';
import type { EmailContent } from './mail-templates';

/** Gmail admite hasta ~100 destinatarios por mensaje; usamos lotes de 90. */
const BCC_BATCH = 90;
/** Resend admite hasta 50 destinatarios por correo (to + bcc). */
const RESEND_BCC_BATCH = 49;
const RESEND_URL = 'https://api.resend.com/emails';
/** Ningún envío puede dejar colgada una petición (pagos, tienda, PDFs). */
const SEND_TIMEOUT_MS = 15_000;

export interface SendOptions {
  to?: string;
  /** Envíos masivos (anuncios, clases): cada destinatario queda oculto. */
  bcc?: string[];
}

const htmlToText = (html: string) =>
  html
    .replace(/<(style|title|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<div style="display:none[\s\S]*?<\/div>/i, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h1|h2|li|table)>/gi, '\n')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#\d+;/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();

/**
 * Único punto de envío de correos del backend.
 *
 * Dos transportes, elegidos por variables de entorno:
 *  - **Resend (API HTTPS)** si existe `RESEND_API_KEY`. Es el que se usa en
 *    producción: Render (plan Free) bloquea los puertos SMTP, pero no HTTPS.
 *    El remitente sale de `MAIL_FROM` (ej. `notificaciones@framegym.cl`, un
 *    dominio verificado en Resend) y las respuestas van a `EMAIL_USER`.
 *  - **Gmail (SMTP)** con `EMAIL_USER` / `EMAIL_PASS`, como siempre. Sigue
 *    sirviendo en local sin cambiar nada.
 *
 * - `send()` lanza `ServiceUnavailableException` si falla: úsalo cuando el
 *   usuario espera el correo (código, enlace, PDF pedido a Atlas).
 * - `trySend()` nunca lanza y devuelve true/false: úsalo para avisos que no
 *   deben romper la operación principal (boletas, clases, anuncios).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resendKey = (process.env.RESEND_API_KEY || '').trim();
  private readonly gmailUser = (
    process.env.EMAIL_USER ||
    process.env.SMTP_USER ||
    ''
  ).trim();
  private readonly from = this.resendKey
    ? // Acepta "notificaciones@framegym.cl" o "FrameGym <notificaciones@framegym.cl>".
      (process.env.MAIL_FROM || '').trim().replace(/^.*<([^>]+)>.*$/, '$1')
    : this.gmailUser;
  /** Buzón real del gimnasio: recibe las respuestas y la copia de los masivos. */
  private readonly replyTo = this.gmailUser || this.from;
  private readonly transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER || process.env.SMTP_USER,
      pass: process.env.EMAIL_PASS || process.env.SMTP_PASS,
    },
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: SEND_TIMEOUT_MS,
  });

  constructor() {
    if (this.resendKey && !this.from) {
      this.logger.error(
        'RESEND_API_KEY está definido pero falta MAIL_FROM: no se enviarán correos.',
      );
    }
  }

  isConfigured() {
    return !!this.from;
  }

  /** 'resend' | 'gmail', útil para logs y pruebas. */
  get provider() {
    return this.resendKey ? 'resend' : 'gmail';
  }

  async send(email: EmailContent, opts: SendOptions): Promise<void> {
    if (!this.from) {
      throw new ServiceUnavailableException(
        'El envío de correos no está configurado en el servidor.',
      );
    }
    const bcc = Array.from(
      new Set(
        (opts.bcc || []).map((e) => e.trim()).filter((e) => e.includes('@')),
      ),
    );
    if (!opts.to && bcc.length === 0) return;

    const base: OutgoingMail = {
      from: `"${email.senderName.replace(/["<>]/g, '')}" <${this.from}>`,
      subject: email.subject,
      html: email.html,
      text: htmlToText(email.html),
      attachments: email.attachments,
    };
    const batch = this.resendKey ? RESEND_BCC_BATCH : BCC_BATCH;

    try {
      if (opts.to) {
        await this.deliver({ ...base, to: opts.to });
      }
      for (let i = 0; i < bcc.length; i += batch) {
        await this.deliver({
          ...base,
          to: this.replyTo,
          bcc: bcc.slice(i, i + batch),
        });
      }
    } catch (err) {
      this.logger.error(
        `Fallo al enviar "${email.subject}" (${this.provider}): ${(err as Error)?.message}`,
      );
      throw new ServiceUnavailableException(
        'No pudimos enviar el correo. Intenta nuevamente en unos minutos.',
      );
    }
  }

  async trySend(email: EmailContent, opts: SendOptions): Promise<boolean> {
    if (!this.from) {
      this.logger.warn(`Correo omitido (sin remitente): "${email.subject}"`);
      return false;
    }
    try {
      await this.send(email, opts);
      return true;
    } catch {
      return false;
    }
  }

  private async deliver(mail: OutgoingMail): Promise<void> {
    if (!this.resendKey) {
      await this.transporter.sendMail({
        ...mail,
        replyTo:
          this.replyTo && this.replyTo !== this.from ? this.replyTo : undefined,
      });
      return;
    }

    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: mail.from,
        to: [mail.to],
        bcc: mail.bcc,
        reply_to:
          this.replyTo && this.replyTo !== this.from ? this.replyTo : undefined,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        attachments: mail.attachments?.map(toResendAttachment),
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Resend respondió ${res.status}: ${detail}`);
    }
  }
}

interface OutgoingMail {
  from: string;
  to?: string;
  bcc?: string[];
  subject: string;
  html: string;
  text: string;
  attachments?: Attachment[];
}

/** Adjunto de nodemailer → formato de Resend (base64 + content_id para imágenes inline). */
const toResendAttachment = (a: Attachment) => {
  const raw = a.content;
  const content = Buffer.isBuffer(raw)
    ? raw.toString('base64')
    : typeof raw === 'string'
      ? Buffer.from(raw, (a.encoding as BufferEncoding) || 'utf8').toString(
          'base64',
        )
      : undefined;
  if (!content) {
    throw new Error(`Adjunto sin contenido en memoria: ${a.filename}`);
  }
  return {
    filename: typeof a.filename === 'string' ? a.filename : undefined,
    content,
    content_type: a.contentType,
    content_id: a.cid,
  };
};
