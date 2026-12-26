'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  FiActivity,
  FiAlertTriangle,
  FiArrowRight,
  FiAward,
  FiCalendar,
  FiCamera,
  FiCheckCircle,
  FiCreditCard,
  FiEye,
  FiEyeOff,
  FiHash,
  FiLock,
  FiMail,
  FiMapPin,
  FiShield,
  FiTrash2,
  FiUser,
  FiXCircle,
} from 'react-icons/fi';
import { auth } from '@/lib/firebase';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import { accountApi, AccountData } from '@/lib/services/account.api';
import VerifyIdentityModal from './_components/VerifyIdentityModal';
import {
  ChangeEmailModal,
  ChangePasswordModal,
  DeleteAccountModal,
  EditProfileModal,
  VerifyEmailModal,
} from './_components/ActionModals';
import MiCuentaSkeleton from './MiCuentaSkeleton';
import styles from './Micuenta.module.css';

const ACTIVITY_LABELS: Record<string, string> = {
  'reauth.password': 'Verificación con contraseña',
  'reauth.code': 'Verificación con código',
  'reauth.code_sent': 'Código enviado al correo',
  'profile.update': 'Datos personales actualizados',
  'profile.photo': 'Foto de perfil actualizada',
  'email.change_requested': 'Solicitud de cambio de correo',
  'email.change': 'Correo cambiado',
  'email.verify_sent': 'Código de verificación de correo enviado',
  'email.verify': 'Verificación de correo',
  'password.change': 'Contraseña cambiada',
};

const fmtDate = (iso?: string | null, withTime = false) => {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};

const ageFrom = (iso: string) => {
  if (!iso) return null;
  const b = new Date(`${iso}T12:00:00`);
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return isNaN(a) ? null : a;
};

/** 12.345.678-5 → 12.•••.•••-5 */
const maskRut = (rut: string) => (rut ? rut.replace(/^(\d{1,2})\.\d{3}\.\d{3}/, '$1.•••.•••') : '');

const container = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const item = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } },
};

const VERIFY_REASONS = {
  profile: 'editar tus datos personales',
  email: 'cambiar tu correo',
  password: 'cambiar tu contraseña',
  delete: 'eliminar tu cuenta',
} as const;

type ModalKind = 'profile' | 'email' | 'verifyEmail' | 'password' | 'delete' | null;

export default function MiCuentaPage() {
  const router = useRouter();
  const [data, setData] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<ModalKind>(null);
  const [showRut, setShowRut] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Verificación primero: el formulario solo se abre después de confirmar la
  // identidad. El permiso (5 min, un solo uso) vive solo en memoria.
  const [verifyFor, setVerifyFor] = useState<Exclude<ModalKind, 'verifyEmail' | null> | null>(null);
  const [reauthToken, setReauthToken] = useState<string | null>(null);

  const openProtected = (kind: Exclude<ModalKind, 'verifyEmail' | null>) => {
    setReauthToken(null);
    setVerifyFor(kind);
  };

  const closeModal = () => {
    setModal(null);
    setReauthToken(null);
  };

  const load = useCallback(async () => {
    try {
      setData(await accountApi.me());
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : 'No se pudo cargar tu cuenta.', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) router.replace('/login');
      else load();
    });
    return () => unsub();
  }, [router, load]);

  // Al salir de la página no queda nada sensible en memoria visible.
  useEffect(() => () => setShowRut(false), []);

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/login');
  };

  const endSession = async (message: string, to = '/login') => {
    closeModal();
    setToast({ message, type: 'success' });
    setTimeout(async () => {
      await signOut(auth).catch(() => undefined);
      router.replace(to);
    }, 2200);
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setToast({ message: 'Usa una imagen JPG, PNG o WEBP de hasta 5 MB.', type: 'error' });
      return;
    }
    setPhotoBusy(true);
    try {
      const { photoUrl } = await accountApi.uploadPhoto(file);
      setData((d) => (d ? { ...d, photoUrl } : d));
      setToast({ message: 'Foto de perfil actualizada.', type: 'success' });
    } catch (err) {
      setToast({ message: err instanceof Error ? err.message : 'No se pudo subir la foto.', type: 'error' });
    } finally {
      setPhotoBusy(false);
    }
  };

  if (loading) return <MiCuentaSkeleton />;

  const fullName = data ? `${data.nombre} ${data.apellido}`.trim() || 'Atleta FrameGym' : '';
  const initials = fullName.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const age = data ? ageFrom(data.fechaNacimiento) : null;

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />
      <main className={`${styles.mainContent} fg-page-enter`}>
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className={styles.pageHead}>
          <h1>Mi Cuenta</h1>
          <span className={styles.secureBadge}><FiShield /> Sección protegida</span>
        </motion.div>

        {data && (
          <motion.div variants={container} initial="hidden" animate="show" className={styles.layout}>
            {/* ------------------------------------------------ Encabezado */}
            <motion.section variants={item} className={`${styles.card} ${styles.heroCard}`}>
              <div className={styles.avatarWrap}>
                <button
                  type="button"
                  className={styles.avatar}
                  onClick={() => fileRef.current?.click()}
                  disabled={photoBusy}
                  aria-label="Cambiar foto de perfil"
                >
                  {data.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.photoUrl} alt="Foto de perfil" referrerPolicy="no-referrer" />
                  ) : (
                    <span className={styles.avatarInitials}>{initials}</span>
                  )}
                  <span className={styles.avatarOverlay}>
                    {photoBusy ? <span className={styles.btnSpinner} /> : <><FiCamera /> Cambiar</>}
                  </span>
                </button>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPhoto} />
              </div>
              <div className={styles.heroInfo}>
                <span className={styles.eyebrow}>Espacio atleta</span>
                <h2 className={styles.heroName}>{fullName}</h2>
                <p className={styles.heroMail}><FiMail /> {data.email}</p>
                <div className={styles.heroChips}>
                  <span className={`${styles.chip} ${data.membership.active ? styles.chipGold : styles.chipMuted}`}>
                    <FiAward /> {data.membership.planName}
                  </span>
                  {data.sucursal && <span className={styles.chip}><FiMapPin /> {data.sucursal.nombre}</span>}
                  {data.memberSince && <span className={styles.chip}><FiCalendar /> Socio desde {fmtDate(data.memberSince)}</span>}
                </div>
              </div>
            </motion.section>

            {/* ------------------------------------------- Datos personales */}
            <motion.section variants={item} className={styles.card}>
              <header className={styles.cardHead}>
                <span className={styles.cardIcon}><FiUser /></span>
                <h3>Datos personales</h3>
                <button type="button" className={styles.btnSmall} onClick={() => openProtected('profile')}>
                  <FiLock /> Editar
                </button>
              </header>
              <dl className={styles.dataList}>
                <div className={styles.dataRow}>
                  <dt><FiUser /> Nombre completo</dt>
                  <dd>{fullName}</dd>
                </div>
                <div className={styles.dataRow}>
                  <dt><FiHash /> RUT</dt>
                  <dd className={styles.ddInline}>
                    <span className={styles.mono}>{showRut ? data.rut : maskRut(data.rut) || 'No registrado'}</span>
                    {data.rut && (
                      <button type="button" className={styles.iconBtn} onClick={() => setShowRut((s) => !s)} aria-label={showRut ? 'Ocultar RUT' : 'Mostrar RUT'}>
                        {showRut ? <FiEyeOff /> : <FiEye />}
                      </button>
                    )}
                  </dd>
                </div>
                <div className={styles.dataRow}>
                  <dt><FiCalendar /> Fecha de nacimiento</dt>
                  <dd>
                    {data.fechaNacimiento ? fmtDate(data.fechaNacimiento) : 'No registrada'}
                    {age !== null && data.fechaNacimiento && <small className={styles.muted}> · {age} años</small>}
                  </dd>
                </div>
                <div className={styles.dataRow}>
                  <dt><FiMapPin /> Sede</dt>
                  <dd>
                    <span className={styles.ddAction}>
                      <span>
                        {data.sucursal ? data.sucursal.nombre : 'Sin sede asignada'}
                        {data.sucursal?.direccion && <small className={styles.subLine}>{[data.sucursal.direccion, data.sucursal.comuna].filter(Boolean).join(', ')}</small>}
                      </span>
                      <Link href="/membresia?accion=cambio-sede" className={styles.btnSmall}>
                        Solicitar cambio
                      </Link>
                    </span>
                  </dd>
                </div>
              </dl>
              <p className={styles.cardFoot}><FiLock /> Para editar estos datos primero debes verificar tu identidad. El cambio de sede se tramita en Membresía.</p>
            </motion.section>

            {/* ------------------------------------------- Acceso y seguridad */}
            <motion.section variants={item} className={styles.card}>
              <header className={styles.cardHead}>
                <span className={styles.cardIcon}><FiShield /></span>
                <h3>Acceso y seguridad</h3>
              </header>
              <dl className={styles.dataList}>
                <div className={styles.dataRow}>
                  <dt><FiMail /> Correo</dt>
                  <dd className={styles.ddAction}>
                    <span>
                      {data.email}
                      <small className={data.emailVerified ? styles.okText : styles.warnText}>
                        {data.emailVerified ? (
                          <><FiCheckCircle /> Verificado</>
                        ) : (
                          <>
                            <FiXCircle /> Sin verificar ·{' '}
                            <button type="button" className={styles.inlineLink} onClick={() => setModal('verifyEmail')}>
                              Verificar ahora
                            </button>
                          </>
                        )}
                      </small>
                    </span>
                    <button type="button" className={styles.btnSmall} onClick={() => openProtected('email')}>Cambiar</button>
                  </dd>
                </div>
                <div className={styles.dataRow}>
                  <dt><FiLock /> Contraseña</dt>
                  <dd className={styles.ddAction}>
                    <span>
                      <span className={styles.pwdDots}>••••••••••</span>
                      <small className={styles.subLine}>
                        {data.security.passwordChangedAt ? `Actualizada el ${fmtDate(data.security.passwordChangedAt)}` : 'Por seguridad, nunca se muestra'}
                      </small>
                    </span>
                    <button type="button" className={styles.btnSmall} onClick={() => openProtected('password')}>Cambiar</button>
                  </dd>
                </div>
              </dl>
              {data.security.lockedUntil && (
                <p className={styles.lockNotice}><FiAlertTriangle /> Verificación bloqueada hasta las {new Date(data.security.lockedUntil).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })} por intentos fallidos.</p>
              )}
              <div className={styles.activity}>
                <h4><FiActivity /> Actividad reciente</h4>
                {data.security.activity.length ? (
                  <ul>
                    {data.security.activity.map((a, i) => (
                      <li key={i}>
                        <span className={a.success ? styles.dotOk : styles.dotFail} />
                        <span>{ACTIVITY_LABELS[a.action] || a.action}{!a.success && ' (fallido)'}</span>
                        <time>{fmtDate(a.at, true)}</time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.muted}>Sin actividad de seguridad registrada.</p>
                )}
              </div>
            </motion.section>

            {/* ------------------------------------------------- Membresía */}
            <motion.section variants={item} className={`${styles.card} ${styles.planCard}`}>
              <header className={styles.cardHead}>
                <span className={`${styles.cardIcon} ${styles.cardIconGold}`}><FiAward /></span>
                <h3>Membresía</h3>
              </header>
              <div className={styles.planBody}>
                <span className={styles.eyebrow}>Plan actual</span>
                <p className={styles.planName}>{data.membership.planName}</p>
                <span className={`${styles.statusPill} ${data.membership.active ? styles.statusOn : styles.statusOff}`}>
                  {data.membership.active ? 'Activa' : 'Inactiva'}
                </span>
                {data.membership.vencimiento && (
                  <p className={styles.subLine}>Vence el {fmtDate(data.membership.vencimiento)}</p>
                )}
              </div>
              <Link href="/membresia" className={styles.btnPrimaryLink}>
                {data.membership.active ? 'Cambiar membresía' : 'Elegir membresía'} <FiArrowRight />
              </Link>
            </motion.section>

            {/* --------------------------------------------- Método de pago */}
            <motion.section variants={item} className={styles.card}>
              <header className={styles.cardHead}>
                <span className={styles.cardIcon}><FiCreditCard /></span>
                <h3>Método de pago</h3>
              </header>
              {data.payment ? (
                <>
                  <div className={styles.payCard} aria-label="Tarjeta de pago">
                    <div className={styles.payTop}>
                      <span className={styles.payChip} aria-hidden />
                      <span className={styles.payBrand}>{data.payment.brand || 'Tarjeta'}</span>
                    </div>
                    <p className={styles.payNumber}>
                      •••• •••• •••• {data.payment.last4 || '••••'}
                    </p>
                    <div className={styles.payBottom}>
                      <span>
                        <small>Titular</small>
                        {fullName}
                      </span>
                      <span>
                        <small>Vence</small>
                        {data.payment.expiry || '••/••'}
                      </span>
                    </div>
                  </div>
                  <p className={styles.subLine}>
                    {data.payment.method ? `Último pago: ${data.payment.method}` : 'Tarjeta guardada para tu membresía'}
                    {!data.payment.saved && ' · no hay tarjeta guardada para renovar'}
                  </p>
                </>
              ) : (
                <p className={styles.muted}>Aún no registras pagos de membresía.</p>
              )}
              <p className={styles.cardFoot}><FiLock /> Por seguridad solo mostramos los últimos 4 dígitos.</p>
            </motion.section>

            {/* ------------------------------------------------- Peligro */}
            <motion.section variants={item} className={`${styles.card} ${styles.dangerCard}`}>
              <header className={styles.cardHead}>
                <span className={`${styles.cardIcon} ${styles.cardIconDanger}`}><FiAlertTriangle /></span>
                <h3>Eliminar cuenta</h3>
              </header>
              <p className={styles.modalText}>
                Cierra tu cuenta de forma permanente. Te pediremos verificar tu identidad antes de continuar.
              </p>
              <button type="button" className={styles.btnDangerOutline} onClick={() => openProtected('delete')}>
                <FiTrash2 /> Eliminar mi cuenta
              </button>
            </motion.section>
          </motion.div>
        )}
      </main>

      {data && (
        <>
          {reauthToken && (
            <>
              <EditProfileModal
                open={modal === 'profile'}
                data={data}
                reauthToken={reauthToken}
                onClose={closeModal}
                onSaved={(msg) => {
                  closeModal();
                  setToast({ message: msg, type: 'success' });
                  load();
                }}
              />
              <ChangeEmailModal
                open={modal === 'email'}
                currentEmail={data.email}
                reauthToken={reauthToken}
                onClose={closeModal}
                onChanged={(msg) => endSession(msg)}
              />
              <ChangePasswordModal
                open={modal === 'password'}
                reauthToken={reauthToken}
                onClose={closeModal}
                onChanged={(msg) => endSession(msg)}
              />
              <DeleteAccountModal
                open={modal === 'delete'}
                planActive={data.membership.active}
                reauthToken={reauthToken}
                onClose={closeModal}
                onDeleted={() => endSession('Tu cuenta fue eliminada. ¡Gracias por entrenar con nosotros!', '/')}
              />
            </>
          )}
          <VerifyEmailModal
            open={modal === 'verifyEmail'}
            email={data.email}
            onClose={() => setModal(null)}
            onVerified={(msg) => {
              setModal(null);
              setToast({ message: msg, type: 'success' });
              load();
            }}
          />
          <VerifyIdentityModal
            open={!!verifyFor}
            reason={VERIFY_REASONS[verifyFor || 'profile']}
            hasPassword={data.security.hasPassword}
            onVerified={(token) => {
              setReauthToken(token);
              setModal(verifyFor);
              setVerifyFor(null);
              load();
            }}
            onCancel={() => setVerifyFor(null)}
          />
        </>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} duration={4500} />}
      <Footer />
    </div>
  );
}
