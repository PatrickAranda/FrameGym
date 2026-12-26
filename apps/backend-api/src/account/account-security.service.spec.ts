import { HttpException, UnauthorizedException } from '@nestjs/common';
import { AccountSecurityService } from './account-security.service';
import {
  CODE_MAX_ATTEMPTS,
  CODE_MAX_SENDS_PER_WINDOW,
  CODE_RESEND_COOLDOWN_MS,
  CODE_TTL_MS,
  PASSWORD_MAX_FAILURES,
  REAUTH_TTL_MS,
} from './account.constants';

/** Firestore mínimo en memoria: doc().get/set(merge)/delete y runTransaction. */
function fakeFirestore() {
  const store = new Map<string, any>();
  const docRef = (path: string) => ({
    path,
    async get() {
      const v = store.get(path);
      return {
        exists: v !== undefined,
        data: () => (v ? structuredClone(v) : undefined),
      };
    },
    async set(data: any, opts?: { merge?: boolean }) {
      store.set(
        path,
        opts?.merge
          ? { ...(store.get(path) || {}), ...structuredClone(data) }
          : structuredClone(data),
      );
    },
    async delete() {
      store.delete(path);
    },
  });
  const db: any = {
    collection: (c: string) => ({ doc: (id: string) => docRef(`${c}/${id}`) }),
    runTransaction: async (fn: any) =>
      fn({
        get: (ref: any) => ref.get(),
        set: (ref: any, data: any, opts: any) => ref.set(data, opts),
      }),
  };
  return { db, store };
}

describe('AccountSecurityService', () => {
  let svc: AccountSecurityService;
  let store: Map<string, any>;
  let clock: number;
  const uid = 'user-1';

  beforeEach(() => {
    process.env.ACCOUNT_SECURITY_SECRET = 'x'.repeat(40);
    const f = fakeFirestore();
    store = f.store;
    svc = new AccountSecurityService(f.db);
    clock = 1_700_000_000_000;
    svc.now = () => clock;
  });

  it('guarda el código hasheado, nunca en claro', async () => {
    const code = await svc.issueCode(uid, 'reauth');
    expect(code).toMatch(/^\d{6}$/);
    const raw = JSON.stringify(store.get(`account_security/${uid}`));
    expect(raw).not.toContain(code);
    expect(store.get(`account_security/${uid}`).codes.reauth.hash).toHaveLength(
      64,
    );
  });

  it('acepta el código correcto una sola vez', async () => {
    const code = await svc.issueCode(uid, 'email-change', 'nuevo@correo.cl');
    await expect(svc.consumeCode(uid, 'email-change', code)).resolves.toBe(
      'nuevo@correo.cl',
    );
    await expect(
      svc.consumeCode(uid, 'email-change', code),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('un código de un propósito no sirve para otro', async () => {
    const code = await svc.issueCode(uid, 'email-change', 'a@b.cl');
    await expect(svc.consumeCode(uid, 'reauth', code)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('el código de verificación de correo devuelve el correo al que se envió', async () => {
    const code = await svc.issueCode(uid, 'email-verify', 'socio@gmail.com');
    await expect(svc.consumeCode(uid, 'email-verify', code)).resolves.toBe(
      'socio@gmail.com',
    );
  });

  it('rechaza el código expirado', async () => {
    const code = await svc.issueCode(uid, 'reauth');
    clock += CODE_TTL_MS + 1;
    await expect(svc.consumeCode(uid, 'reauth', code)).rejects.toThrow(
      /expiró/,
    );
  });

  it('invalida el código y bloquea tras demasiados intentos', async () => {
    const code = await svc.issueCode(uid, 'reauth');
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < CODE_MAX_ATTEMPTS; i++) {
      await expect(svc.consumeCode(uid, 'reauth', wrong)).rejects.toBeDefined();
    }
    // Incluso el código correcto falla: quedó invalidado y bloqueado.
    await expect(svc.consumeCode(uid, 'reauth', code)).rejects.toBeInstanceOf(
      HttpException,
    );
    await expect(svc.issueCode(uid, 'reauth')).rejects.toThrow(/bloqueada/);
  });

  it('aplica cooldown entre envíos y un máximo por hora', async () => {
    await svc.issueCode(uid, 'reauth');
    await expect(svc.issueCode(uid, 'reauth')).rejects.toThrow(/Espera/);
    for (let i = 1; i < CODE_MAX_SENDS_PER_WINDOW; i++) {
      clock += CODE_RESEND_COOLDOWN_MS;
      await svc.issueCode(uid, 'reauth');
    }
    clock += CODE_RESEND_COOLDOWN_MS;
    await expect(svc.issueCode(uid, 'reauth')).rejects.toThrow(/máximo/);
  });

  it('bloquea la verificación por contraseña tras varios fallos', async () => {
    for (let i = 0; i < PASSWORD_MAX_FAILURES; i++)
      await svc.registerPasswordFailure(uid);
    await expect(svc.assertPasswordAttemptAllowed(uid)).rejects.toThrow(
      /bloqueada/,
    );
  });

  it('el permiso de re-verificación es de un solo uso y expira', async () => {
    const { reauthToken } = await svc.issueReauthToken(uid, 'password');
    await expect(svc.consumeReauthToken(uid, reauthToken)).resolves.toBe(
      'password',
    );
    await expect(
      svc.consumeReauthToken(uid, reauthToken),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const second = await svc.issueReauthToken(uid, 'email-code');
    clock += REAUTH_TTL_MS + 1;
    await expect(
      svc.consumeReauthToken(uid, second.reauthToken),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('el permiso de un usuario no sirve para otro', async () => {
    const { reauthToken } = await svc.issueReauthToken(uid, 'password');
    await expect(
      svc.consumeReauthToken('otro', reauthToken),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(svc.consumeReauthToken(uid, undefined)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  describe('enlace de verificación de correo', () => {
    it('guarda solo el HMAC del token y lo entrega una sola vez', async () => {
      const token = await svc.issueEmailVerifyToken(uid, 'socio@mail.cl');
      expect(token.length).toBeGreaterThanOrEqual(40);
      const raw = JSON.stringify(store.get(`account_security/${uid}`));
      expect(raw).not.toContain(token);

      await expect(svc.consumeEmailVerifyToken(uid, token)).resolves.toBe(
        'socio@mail.cl',
      );
      await expect(svc.consumeEmailVerifyToken(uid, token)).rejects.toThrow(
        'ya fue usado',
      );
    });

    it('rechaza un token ajeno sin bloquear la cuenta', async () => {
      await svc.issueEmailVerifyToken(uid, 'socio@mail.cl');
      for (let i = 0; i < 10; i++) {
        await expect(
          svc.consumeEmailVerifyToken(uid, 'token-falso-de-un-tercero-123'),
        ).rejects.toThrow('no es válido');
      }
      expect(store.get(`account_security/${uid}`).lockedUntil).toBeUndefined();
    });

    it('vence a las 24 horas', async () => {
      const token = await svc.issueEmailVerifyToken(uid, 'socio@mail.cl');
      clock += 24 * 60 * 60 * 1000 + 1;
      await expect(svc.consumeEmailVerifyToken(uid, token)).rejects.toThrow(
        'expiró',
      );
    });

    it('respeta el cooldown de reenvío', async () => {
      await svc.issueEmailVerifyToken(uid, 'socio@mail.cl');
      await expect(
        svc.issueEmailVerifyToken(uid, 'socio@mail.cl'),
      ).rejects.toBeInstanceOf(HttpException);
      clock += CODE_RESEND_COOLDOWN_MS;
      await expect(
        svc.issueEmailVerifyToken(uid, 'socio@mail.cl'),
      ).resolves.toBeTruthy();
    });
  });
});
