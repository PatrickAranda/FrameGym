'use client';

import { useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiCheck, FiEdit3, FiEye, FiEyeOff, FiLock, FiMail, FiMapPin } from 'react-icons/fi';
import AccountModal from './AccountModal';
import CodeInput from './CodeInput';
import { accountApi, AccountData } from '@/lib/services/account.api';
import styles from '../Micuenta.module.css';


const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** 12345678-5 → 12.345.678-5 mientras se escribe. */
export const formatRutInput = (raw: string) => {
  const clean = raw.replace(/[^0-9kK]/g, '').toUpperCase().slice(0, 9);
  if (clean.length < 2) return clean;
  const body = clean.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${body}-${clean.slice(-1)}`;
};

// =================================================================== Perfil

interface EditProfileProps {
  open: boolean;
  data: AccountData;
  onClose: () => void;
  /** Permiso entregado tras verificar la identidad (5 min, un solo uso). */
  reauthToken: string;
  onSaved: (message: string) => void;
}

export function EditProfileModal({ open, data, onClose, reauthToken, onSaved }: EditProfileProps) {
  const initial = useMemo(
    () => ({
      nombre: data.nombre,
      apellido: data.apellido,
      rut: data.rut,
      fechaNacimiento: data.fechaNacimiento,
    }),
    [data],
  );
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(initial);
      setError('');
    }
  }, [open, initial]);

  const changes = useMemo(() => {
    const diff: Record<string, string> = {};
    (Object.keys(form) as Array<keyof typeof form>).forEach((k) => {
      if (form[k].trim() !== (initial[k] || '').trim()) diff[k] = form[k].trim();
    });
    return diff;
  }, [form, initial]);

  const maxDate = new Date(Date.now() - 14 * 365.25 * 864e5).toISOString().slice(0, 10);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Object.keys(changes).length) return onClose();
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.updateProfile(reauthToken, changes);
      onSaved(r.message);
    } catch (err) {
      setError(errMsg(err, 'No se pudieron guardar los cambios.'));
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: k === 'rut' ? formatRutInput(e.target.value) : e.target.value }));

  return (
    <AccountModal open={open} onClose={onClose} busy={busy} icon={<FiEdit3 />} title="Editar datos personales" subtitle="Identidad verificada. Tienes 5 minutos para guardar.">
      <form className={styles.modalForm} onSubmit={submit}>
        <div className={styles.formGrid}>
          <div>
            <label className={styles.fieldLabel} htmlFor="pf-nombre">Nombre</label>
            <input id="pf-nombre" className={styles.input} value={form.nombre} onChange={set('nombre')} maxLength={50} autoComplete="given-name" required />
          </div>
          <div>
            <label className={styles.fieldLabel} htmlFor="pf-apellido">Apellido</label>
            <input id="pf-apellido" className={styles.input} value={form.apellido} onChange={set('apellido')} maxLength={50} autoComplete="family-name" required />
          </div>
          <div>
            <label className={styles.fieldLabel} htmlFor="pf-rut">RUT</label>
            <input id="pf-rut" className={styles.input} value={form.rut} onChange={set('rut')} placeholder="12.345.678-9" autoComplete="off" required />
          </div>
          <div>
            <label className={styles.fieldLabel} htmlFor="pf-fecha">Fecha de nacimiento</label>
            <input id="pf-fecha" type="date" className={styles.input} value={form.fechaNacimiento} max={maxDate} min="1920-01-01" onChange={set('fechaNacimiento')} />
          </div>
        </div>
        <p className={styles.modalHint}>
          <FiMapPin /> La sede no se edita aquí: usa &quot;Solicitar cambio&quot; para tramitarla en Membresía.
        </p>
        {error && <p className={styles.formError}>{error}</p>}
        <div className={styles.modalActions}>
          <button type="button" className={styles.btnGhost} onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className={styles.btnPrimary} disabled={busy || !Object.keys(changes).length}>
            {busy ? <span className={styles.btnSpinner} /> : <><FiCheck /> Guardar cambios</>}
          </button>
        </div>
      </form>
    </AccountModal>
  );
}

// =================================================================== Correo

interface EmailProps {
  open: boolean;
  currentEmail: string;
  onClose: () => void;
  /** Permiso entregado tras verificar la identidad (5 min, un solo uso). */
  reauthToken: string;
  onChanged: (message: string) => void;
}

export function ChangeEmailModal({ open, currentEmail, onClose, reauthToken, onChanged }: EmailProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [newEmail, setNewEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setStep('email');
      setNewEmail('');
      setCode('');
      setError('');
    }
  }, [open]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.startEmailChange(reauthToken, newEmail.trim());
      setSentTo(r.sentTo);
      setStep('code');
    } catch (err) {
      setError(errMsg(err, 'No se pudo iniciar el cambio de correo.'));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (c = code) => {
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.confirmEmailChange(c);
      onChanged(r.message);
    } catch (err) {
      setError(errMsg(err, 'Código inválido.'));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccountModal open={open} onClose={onClose} busy={busy} icon={<FiMail />} title="Cambiar correo" subtitle={`Correo actual: ${currentEmail}`}>
      {step === 'email' ? (
        <form className={styles.modalForm} onSubmit={start}>
          <label className={styles.fieldLabel} htmlFor="new-email">Nuevo correo</label>
          <input id="new-email" type="email" className={styles.input} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="tu-nuevo@correo.com" autoComplete="email" maxLength={254} required />
          <p className={styles.modalHint}>Te enviaremos un código a la nueva dirección para confirmar que es tuya.</p>
          {error && <p className={styles.formError}>{error}</p>}
          <button type="submit" className={styles.btnPrimary} disabled={busy || !newEmail}>
            {busy ? <span className={styles.btnSpinner} /> : 'Continuar'}
          </button>
        </form>
      ) : (
        <div className={styles.modalForm}>
          <p className={styles.modalText}>Ingresa el código que enviamos a <strong>{sentTo}</strong>.</p>
          <CodeInput value={code} onChange={setCode} onComplete={confirm} disabled={busy} />
          {error && <p className={styles.formError}>{error}</p>}
          <button type="button" className={styles.btnPrimary} disabled={busy || code.length !== 6} onClick={() => confirm()}>
            {busy ? <span className={styles.btnSpinner} /> : 'Confirmar nuevo correo'}
          </button>
          <p className={styles.modalHint}>Al confirmar se cerrarán todas tus sesiones por seguridad.</p>
        </div>
      )}
    </AccountModal>
  );
}

// ======================================================= Verificar correo

interface VerifyEmailProps {
  open: boolean;
  email: string;
  onClose: () => void;
  onVerified: (message: string) => void;
}

export function VerifyEmailModal({ open, email, onClose, onVerified }: VerifyEmailProps) {
  const [sentTo, setSentTo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setSentTo('');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.sendEmailVerify();
      setSentTo(r.sentTo);
      setCooldown(r.resendIn ?? 60);
    } catch (err) {
      setError(errMsg(err, 'No pudimos enviar el enlace.'));
    } finally {
      setBusy(false);
    }
  };

  /** El enlace se abre en otra pestaña: aquí solo revisamos si ya quedó verificado. */
  const check = async (silent = false) => {
    if (!silent) {
      setBusy(true);
      setError('');
    }
    try {
      const me = await accountApi.me();
      if (me.emailVerified) {
        onVerified('¡Listo! Tu correo quedó verificado.');
      } else if (!silent) {
        setError('Aún no vemos el correo verificado. Abre el enlace que te enviamos y vuelve a intentarlo.');
      }
    } catch (err) {
      if (!silent) setError(errMsg(err, 'No pudimos revisar tu cuenta.'));
    } finally {
      if (!silent) setBusy(false);
    }
  };

  // Mientras el modal espera, revisa cada 5 s si el enlace ya se abrió.
  useEffect(() => {
    if (!open || !sentTo) return;
    const t = setInterval(() => check(true), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sentTo]);

  return (
    <AccountModal open={open} onClose={onClose} busy={busy} icon={<FiMail />} title="Verificar correo" subtitle={email}>
      <div className={styles.modalForm}>
        {!sentTo ? (
          <>
            <p className={styles.modalText}>Te enviaremos un enlace a este correo para confirmar que es tuyo. Vence en 24 horas.</p>
            {error && <p className={styles.formError}>{error}</p>}
            <button type="button" className={styles.btnPrimary} onClick={send} disabled={busy}>
              {busy ? <span className={styles.btnSpinner} /> : 'Enviar enlace'}
            </button>
          </>
        ) : (
          <>
            <p className={styles.modalText}>
              Enviamos un enlace a <strong>{sentTo}</strong>. Ábrelo desde tu correo y esta ventana se actualizará sola.
              Si no lo ves, revisa la carpeta de spam.
            </p>
            {error && <p className={styles.formError}>{error}</p>}
            <button type="button" className={styles.btnPrimary} disabled={busy} onClick={() => check()}>
              {busy ? <span className={styles.btnSpinner} /> : 'Ya lo verifiqué'}
            </button>
            <button type="button" className={styles.btnLink} onClick={send} disabled={busy || cooldown > 0}>
              {cooldown > 0 ? `Reenviar enlace en ${cooldown}s` : 'Reenviar enlace'}
            </button>
          </>
        )}
      </div>
    </AccountModal>
  );
}

// =============================================================== Contraseña

const pwdChecks = (p: string) => [
  { ok: p.length >= 8, label: '8 caracteres o más' },
  { ok: /[A-Z]/.test(p), label: 'Una mayúscula' },
  { ok: /[a-z]/.test(p), label: 'Una minúscula' },
  { ok: /\d/.test(p), label: 'Un número' },
];

interface PasswordProps {
  open: boolean;
  onClose: () => void;
  /** Permiso entregado tras verificar la identidad (5 min, un solo uso). */
  reauthToken: string;
  onChanged: (message: string) => void;
}

export function ChangePasswordModal({ open, onClose, reauthToken, onChanged }: PasswordProps) {
  const [pwd, setPwd] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setPwd('');
      setConfirm('');
      setShow(false);
      setError('');
    }
  }, [open]);

  const checks = pwdChecks(pwd);
  const score = checks.filter((c) => c.ok).length;
  const valid = score === checks.length && pwd === confirm;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.changePassword(reauthToken, pwd);
      setPwd('');
      setConfirm('');
      onChanged(r.message);
    } catch (err) {
      setError(errMsg(err, 'No se pudo cambiar la contraseña.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccountModal open={open} onClose={onClose} busy={busy} icon={<FiLock />} title="Cambiar contraseña" subtitle="Se cerrarán todas tus sesiones al terminar.">
      <form className={styles.modalForm} onSubmit={submit}>
        <label className={styles.fieldLabel} htmlFor="new-pwd">Nueva contraseña</label>
        <div className={styles.inputWrap}>
          <input id="new-pwd" className={styles.input} type={show ? 'text' : 'password'} value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" maxLength={128} />
          <button type="button" className={styles.inputIconBtn} onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
            {show ? <FiEyeOff /> : <FiEye />}
          </button>
        </div>
        <div className={styles.strengthBar} aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={i < score ? styles[`strength${score}`] : ''} />
          ))}
        </div>
        <ul className={styles.checkList}>
          {checks.map((c) => (
            <li key={c.label} className={c.ok ? styles.checkOk : ''}><FiCheck /> {c.label}</li>
          ))}
        </ul>
        <label className={styles.fieldLabel} htmlFor="confirm-pwd">Repite la contraseña</label>
        <input id="confirm-pwd" className={styles.input} type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" maxLength={128} />
        {confirm && pwd !== confirm && <p className={styles.formError}>Las contraseñas no coinciden.</p>}
        {error && <p className={styles.formError}>{error}</p>}
        <button type="submit" className={styles.btnPrimary} disabled={busy || !valid}>
          {busy ? <span className={styles.btnSpinner} /> : 'Cambiar contraseña'}
        </button>
      </form>
    </AccountModal>
  );
}

// ================================================================== Borrar

interface DeleteProps {
  open: boolean;
  planActive: boolean;
  onClose: () => void;
  /** Permiso entregado tras verificar la identidad (5 min, un solo uso). */
  reauthToken: string;
  onDeleted: () => void;
}

export function DeleteAccountModal({ open, planActive, onClose, reauthToken, onDeleted }: DeleteProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setText('');
      setError('');
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (text !== 'ELIMINAR') return;
    setBusy(true);
    setError('');
    try {
      await accountApi.deleteAccount(reauthToken);
      onDeleted();
    } catch (err) {
      setError(errMsg(err, 'No se pudo eliminar la cuenta.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccountModal open={open} onClose={onClose} busy={busy} tone="danger" icon={<FiAlertTriangle />} title="Eliminar cuenta" subtitle="Esta acción no se puede deshacer.">
      <form className={styles.modalForm} onSubmit={submit}>
        <ul className={styles.dangerList}>
          <li>Ya no podrás iniciar sesión con esta cuenta.</li>
          <li>Se borran tu foto, correo, RUT y tarjeta guardada de tu perfil.</li>
          {planActive && <li>Tu membresía activa se cancelará sin reembolso automático.</li>}
          <li>Tus boletas y pedidos se conservan para respaldo legal.</li>
        </ul>
        <label className={styles.fieldLabel} htmlFor="del-confirm">Escribe <strong>ELIMINAR</strong> para confirmar</label>
        <input id="del-confirm" className={`${styles.input} ${styles.inputDanger}`} value={text} onChange={(e) => setText(e.target.value.toUpperCase())} autoComplete="off" />
        {error && <p className={styles.formError}>{error}</p>}
        <div className={styles.modalActions}>
          <button type="button" className={styles.btnGhost} onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className={styles.btnDanger} disabled={busy || text !== 'ELIMINAR'}>
            {busy ? <span className={styles.btnSpinner} /> : 'Eliminar definitivamente'}
          </button>
        </div>
      </form>
    </AccountModal>
  );
}
