import { buildPreviews } from './mail-previews';
import {
  announcementEmail,
  supportTicketAnsweredEmail,
} from './mail-templates';

describe('Plantillas de correo FrameGym', () => {
  const previews = buildPreviews('data:image/png;base64,AAAA');

  it('todas comparten el mismo marco (marca, pie y asunto)', () => {
    expect(previews.length).toBeGreaterThanOrEqual(24);
    for (const { email } of previews) {
      expect(email.subject.length).toBeGreaterThan(5);
      expect(email.senderName).toBeTruthy();
      expect(email.html).toContain('FRAME<span');
      expect(email.html).toContain('Centro de Entrenamiento Integral');
      expect(email.html).not.toMatch(/undefined|NaN|\[object Object\]/);
    }
  });

  it('escapa el texto que escriben usuarios y admins', () => {
    const html = announcementEmail({
      type: 'Informativo',
      title: '<script>alert(1)</script>',
      content: '<img src=x onerror=alert(1)>',
      imageUrl: null,
    }).html;
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(
      supportTicketAnsweredEmail({
        ticketId: 'abc',
        asunto: 'A',
        respuesta: '"><b>x',
      }).html,
    ).not.toContain('"><b>x');
  });

  it('adjunta los PDF en rutinas, recetas, boletas y membresías', () => {
    const withPdf = previews.filter((p) =>
      (p.email.attachments || []).some(
        (a) => a.contentType === 'application/pdf',
      ),
    );
    expect(withPdf.map((p) => p.id)).toEqual(
      expect.arrayContaining([
        '05-membresia-activa',
        '12-tienda-boleta',
        '16-rutina-pdf',
        '17-recetario-pdf',
      ]),
    );
  });

  it('no dibuja botones si FRONTEND_URL no está configurado', () => {
    const prev = process.env.FRONTEND_URL;
    delete process.env.FRONTEND_URL;
    const html = supportTicketAnsweredEmail({
      ticketId: 'abc',
      asunto: 'A',
      respuesta: 'B',
    }).html;
    expect(html).not.toContain('<a href');
    process.env.FRONTEND_URL = prev;
  });
});
