/**
 * Genera un HTML por cada plantilla de correo para revisarlas en el navegador.
 * Uso: pnpm mail:preview [carpeta]   (por defecto ./mail-previews)
 * Las imágenes embebidas (cid:) se reemplazan por data URLs para que se vean.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as QRCode from 'qrcode';
import { buildPreviews } from '../src/mail/mail-previews';
import { DARK_MEDIA } from '../src/mail/mail-layout';

async function main() {
  const out = path.resolve(process.argv[2] || 'mail-previews');
  fs.mkdirSync(out, { recursive: true });
  process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'https://framegym.cl';
  const qr = await QRCode.toDataURL('FG-7K2Q', { margin: 1, width: 352 });

  const index: string[] = [];
  for (const { id, label, email } of buildPreviews(qr)) {
    let html = email.html;
    for (const a of email.attachments || []) {
      if (a.cid && Buffer.isBuffer(a.content)) {
        const mime = String(a.filename).endsWith('.png')
          ? 'image/png'
          : 'image/jpeg';
        html = html
          .split(`cid:${a.cid}`)
          .join(`data:${mime};base64,${a.content.toString('base64')}`);
      }
    }
    fs.writeFileSync(path.join(out, `${id}.html`), html);
    // Variante oscura forzada: lo que ve un cliente con tema oscuro (Apple Mail, Outlook...).
    fs.writeFileSync(
      path.join(out, `${id}.oscuro.html`),
      html.split(DARK_MEDIA).join('@media all'),
    );
    index.push(
      `<li><a href="${id}.html">${label}</a> · <a href="${id}.oscuro.html">oscuro</a> — <small>${email.subject}</small></li>`,
    );
  }
  fs.writeFileSync(
    path.join(out, 'index.html'),
    `<meta charset="utf-8"><h1>Correos FrameGym</h1><ul>${index.join('')}</ul>`,
  );
  console.log(`Vistas previas en ${out}`);
}

void main();
