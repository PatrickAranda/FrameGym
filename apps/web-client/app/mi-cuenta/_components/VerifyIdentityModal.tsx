'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FiEye, FiEyeOff, FiKey, FiMail, FiShield } from 'react-icons/fi';
import AccountModal from './AccountModal';
import CodeInput from './CodeInput';
import { accountApi } from '@/lib/services/account.api';
import styles from '../Micuenta.module.css';

interface Props {
  open: boolean;
  /** Qué se va a autorizar, p. ej. "cambiar tu contraseña". */
  reason: string;
  hasPassword: boolean;
  onVerified: (reauthToken: string) => void;
  onCancel: () => void;
}

type Method = 'password' | 'code';

/**
 * Paso de re-verificación obligatorio antes de cualquier cambio sensible.
 * El servidor valida la contraseña o el código y entrega un permiso de 5 min y
 * un solo uso; aquí solo se mantiene en memoria y se pasa a la acción.
 */
export default function VerifyIdentityModal({ open, reason, hasPassword, onVerified, onCancel }: Props) {
  const [method, setMethod] = useState<Method>(hasPassword ? 'password' : 'code');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setPassword('');
      setCode('');
      setError('');
      setShowPwd(false);
      setMethod(hasPassword ? 'password' : 'code');
    }
  }, [open, hasPassword]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const run = async (fn: () => Promise<{ reauthToken: string }>) => {
    setBusy(true);
    setError('');
    try {
      const { reauthToken } = await fn();
      setPassword('');
      setCode('');
      onVerified(reauthToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos verificar tu identidad.');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.sendCode();
      setSentTo(r.sentTo);
      setCooldown(r.resendIn ?? 60);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos enviar el código.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccountModal
      open={open}
      onClose={onCancel}
      busy={busy}
      icon={<FiShield />}
      title="Verifica tu identidad"
      subtitle={`Para ${reason}, confirma que eres tú.`}
    >
      <div className={styles.methodTabs} role="tablist">
        {hasPassword && (
          <button
            type="button"
            role="tab"
            aria-selected={method === 'password'}
            className={`${styles.methodTab} ${method === 'password' ? styles.methodTabActive : ''}`}
            onClick={() => { setMethod('password'); setError(''); }}
          >
            <FiKey /> Contraseña
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={method === 'code'}
          className={`${styles.methodTab} ${method === 'code' ? styles.methodTabActive : ''}`}
          onClick={() => { setMethod('code'); setError(''); }}
        >
          <FiMail /> Código al correo
        </button>
      </div>

      <AnimatePresence mode="wait">
        {method === 'password' ? (
          <motion.form
            key="pwd"
            className={styles.modalForm}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (password) run(() => accountApi.verifyPassword(password));
            }}
          >
            <label className={styles.fieldLabel} htmlFor="reauth-pwd">Contraseña actual</label>
            <div className={styles.inputWrap}>
              <input
                id="reauth-pwd"
                className={styles.input}
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                maxLength={128}
              />
              <button type="button" className={styles.inputIconBtn} onClick={() => setShowPwd((s) => !s)} aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                {showPwd ? <FiEyeOff /> : <FiEye />}
              </button>
            </div>
            {error && <p className={styles.formError}>{error}</p>}
            <button type="submit" className={styles.btnPrimary} disabled={!password || busy}>
              {busy ? <span className={styles.btnSpinner} /> : 'Verificar'}
            </button>
          </motion.form>
        ) : (
          <motion.div
            key="code"
            className={styles.modalForm}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
          >
            {!sentTo ? (
              <>
                <p className={styles.modalText}>
                  Te enviaremos un código de 6 dígitos a tu correo registrado. Vence en 10 minutos.
                </p>
                {error && <p className={styles.formError}>{error}</p>}
                <button type="button" className={styles.btnPrimary} onClick={sendCode} disabled={busy}>
                  {busy ? <span className={styles.btnSpinner} /> : 'Enviar código'}
                </button>
              </>
            ) : (
              <>
                <p className={styles.modalText}>
                  Ingresa el código que enviamos a <strong>{sentTo}</strong>.
                </p>
                <CodeInput
                  value={code}
                  onChange={setCode}
                  disabled={busy}
                  onComplete={(c) => run(() => accountApi.verifyCode(c))}
                />
                {error && <p className={styles.formError}>{error}</p>}
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={code.length !== 6 || busy}
                  onClick={() => run(() => accountApi.verifyCode(code))}
                >
                  {busy ? <span className={styles.btnSpinner} /> : 'Confirmar código'}
                </button>
                <button type="button" className={styles.btnLink} onClick={sendCode} disabled={busy || cooldown > 0}>
                  {cooldown > 0 ? `Reenviar código en ${cooldown}s` : 'Reenviar código'}
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </AccountModal>
  );
}
