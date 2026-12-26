/**
 * Envía todas las plantillas a un correo para revisarlas en Gmail real
 * (claro, oscuro, web y móvil). Usa el mismo transporte que el backend:
 * Resend si hay RESEND_API_KEY + MAIL_FROM, si no Gmail (EMAIL_USER/EMAIL_PASS).
 *
 * Uso: pnpm mail:test tu-correo@gmail.com [filtro]
 *   filtro opcional: parte del id, por ejemplo "tienda" o "clase".
 */
import 'dotenv/config';
import * as QRCode from 'qrcode';
import { MailService } from '../src/mail/mail.service';
import { buildPreviews } from '../src/mail/mail-previews';

async function main() {
  const [to, filter] = process.argv.slice(2);
  if (!to || !to.includes('@')) {
    console.error('Uso: pnpm mail:test tu-correo@gmail.com [filtro]');
    process.exit(1);
  }
  const mail = new MailService();
  if (!mail.isConfigured()) {
    console.error(
      'Falta RESEND_API_KEY + MAIL_FROM, o EMAIL_USER / EMAIL_PASS, en apps/backend-api/.env',
    );
    process.exit(1);
  }
  console.log(`Enviando con ${mail.provider}...`);
  const qr = await QRCode.toDataURL('FG-7K2Q', { margin: 1, width: 352 });
  const list = buildPreviews(qr).filter(
    (p) => !filter || p.id.includes(filter),
  );
  for (const { id, email } of list) {
    await mail.send({ ...email, subject: `[Prueba] ${email.subject}` }, { to });
    console.log(`✓ ${id}`);
    // Pausa corta para no gatillar el límite del proveedor.
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.log(`Listo: ${list.length} correos enviados a ${to}`);
}

void main();
