import { ServiceUnavailableException } from '@nestjs/common';
import { MailService } from './mail.service';
import { securityCodeEmail } from './mail-templates';

const email = securityCodeEmail({
  code: '123456',
  reason: 'probar',
  ttlMinutes: 10,
});

describe('MailService', () => {
  const OLD = { ...process.env };
  afterEach(() => {
    process.env = { ...OLD };
  });

  it('falla con un mensaje claro si no hay cuenta de correo configurada', async () => {
    delete process.env.EMAIL_USER;
    delete process.env.SMTP_USER;
    const svc = new MailService();
    await expect(svc.send(email, { to: 'a@b.cl' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(svc.trySend(email, { to: 'a@b.cl' })).resolves.toBe(false);
  });

  it('envía con remitente, texto plano y divide los envíos masivos en lotes', async () => {
    process.env.EMAIL_USER = 'framegym@gmail.com';
    const svc = new MailService();
    const sendMail = jest.fn().mockResolvedValue({});
    (svc as any).transporter = { sendMail };

    const bcc = Array.from({ length: 200 }, (_, i) => `socio${i}@mail.cl`);
    await svc.send(email, { bcc: [...bcc, 'socio1@mail.cl', 'no-es-correo'] });

    expect(sendMail).toHaveBeenCalledTimes(3);
    const first = sendMail.mock.calls[0][0];
    expect(first.from).toBe('"FrameGym Seguridad" <framegym@gmail.com>');
    expect(first.text).toContain('Confirma que eres tú');
    expect(sendMail.mock.calls.map((c) => c[0].bcc.length)).toEqual([
      90, 90, 20,
    ]);
  });

  it('convierte errores SMTP en un error amable sin filtrar detalles', async () => {
    process.env.EMAIL_USER = 'framegym@gmail.com';
    const svc = new MailService();
    (svc as any).transporter = {
      sendMail: jest.fn().mockRejectedValue(new Error('535 bad credentials')),
    };
    await expect(svc.send(email, { to: 'a@b.cl' })).rejects.toThrow(
      'No pudimos enviar el correo',
    );
  });

  describe('con Resend (RESEND_API_KEY)', () => {
    const realFetch = global.fetch;
    afterEach(() => {
      global.fetch = realFetch;
    });

    const setup = (response: Partial<Response> = { ok: true }) => {
      process.env.RESEND_API_KEY = 're_test';
      process.env.MAIL_FROM = 'notificaciones@framegym.cl';
      process.env.EMAIL_USER = 'framegymcorp@gmail.com';
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: () => Promise.resolve(''),
        ...response,
      });
      global.fetch = fetchMock as unknown as typeof fetch;
      const svc = new MailService();
      const sendMail = jest.fn();
      (svc as any).transporter = { sendMail };
      return { svc, fetchMock, sendMail };
    };

    it('envía por la API HTTPS (no SMTP) con remitente del dominio y respuesta al Gmail', async () => {
      const { svc, fetchMock, sendMail } = setup();
      expect(svc.provider).toBe('resend');
      await svc.send(email, { to: 'socio@mail.cl' });

      expect(sendMail).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.resend.com/emails');
      expect(init.headers.Authorization).toBe('Bearer re_test');
      const body = JSON.parse(init.body);
      expect(body.from).toBe(
        '"FrameGym Seguridad" <notificaciones@framegym.cl>',
      );
      expect(body.to).toEqual(['socio@mail.cl']);
      expect(body.reply_to).toBe('framegymcorp@gmail.com');
      expect(body.text).toContain('Confirma que eres tú');
    });

    it('convierte adjuntos a base64 y conserva el cid de las imágenes inline', async () => {
      const { svc, fetchMock } = setup();
      await svc.send(
        {
          ...email,
          attachments: [
            {
              filename: 'qr.png',
              content: Buffer.from('png'),
              cid: 'qr_retiro_framegym',
            },
            {
              filename: 'boleta.pdf',
              content: Buffer.from('pdf'),
              contentType: 'application/pdf',
            },
          ],
        },
        { to: 'socio@mail.cl' },
      );
      const body = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(body.attachments).toEqual([
        {
          filename: 'qr.png',
          content: Buffer.from('png').toString('base64'),
          content_id: 'qr_retiro_framegym',
        },
        {
          filename: 'boleta.pdf',
          content: Buffer.from('pdf').toString('base64'),
          content_type: 'application/pdf',
        },
      ]);
    });

    it('divide los masivos en lotes de 49 (límite de 50 destinatarios de Resend)', async () => {
      const { svc, fetchMock } = setup();
      const bcc = Array.from({ length: 100 }, (_, i) => `socio${i}@mail.cl`);
      await svc.send(email, { bcc });
      const sizes = fetchMock.mock.calls.map(
        (c) => JSON.parse(c[1].body).bcc.length,
      );
      expect(sizes).toEqual([49, 49, 2]);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).to).toEqual([
        'framegymcorp@gmail.com',
      ]);
    });

    it('si Resend responde error, lanza el mensaje amable', async () => {
      const { svc } = setup({
        ok: false,
        status: 403,
        text: () => Promise.resolve('domain not verified'),
      });
      await expect(svc.send(email, { to: 'a@b.cl' })).rejects.toThrow(
        'No pudimos enviar el correo',
      );
      await expect(svc.trySend(email, { to: 'a@b.cl' })).resolves.toBe(false);
    });

    it('sin MAIL_FROM no envía y lo informa', async () => {
      process.env.RESEND_API_KEY = 're_test';
      delete process.env.MAIL_FROM;
      const svc = new MailService();
      expect(svc.isConfigured()).toBe(false);
      await expect(svc.send(email, { to: 'a@b.cl' })).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});
