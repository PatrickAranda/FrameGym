'use client';

// Destino del enlace "Verificar mi correo" que enviamos por correo.
// Es pública: el enlace puede abrirse en otro navegador o en el celular,
// sin sesión iniciada. El uid y el token viajan en la URL y el backend los
// valida (token de un solo uso, vence en 24 h).

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FiAlertTriangle, FiCheckCircle, FiLoader } from 'react-icons/fi';
import { auth } from '@/lib/firebase';
import { confirmEmailVerifyLink } from '@/lib/services/account.api';
import { homeRouteFor } from '@/lib/home-route';
import styles from './VerificarCorreo.module.css';

type State = { status: 'loading' } | { status: 'ok'; message: string } | { status: 'error'; message: string };

function VerifyEmail() {
  const params = useSearchParams();
  const uid = params.get('uid') || '';
  const token = params.get('token') || '';
  const [state, setState] = useState<State>({ status: 'loading' });
  const router = useRouter();
  // Destino tras verificar: con sesión de esta cuenta, dashboard o formulario
  // personalizado según corresponda; sin sesión, el login (que hace lo mismo).
  const [next, setNext] = useState('/login');
  const started = useRef(false);

  useEffect(() => {
    // Evita el doble envío del modo estricto de React (el token es de un solo uso).
    if (started.current) return;
    started.current = true;

    if (!uid || !token) return;

    confirmEmailVerifyLink(uid, token)
      .then(async (r) => {
        // Si este navegador tiene la sesión de esa cuenta, refrescamos su estado.
        await auth.authStateReady().catch(() => undefined);
        const user = auth.currentUser;
        let dest = '/login';
        if (user && user.uid === uid) {
          await user.reload().catch(() => undefined);
          await user.getIdToken(true).catch(() => undefined);
          dest = await homeRouteFor(uid);
        }
        setNext(dest);
        setState({ status: 'ok', message: r.message });
        setTimeout(() => router.replace(dest), 2500);
      })
      .catch((err: unknown) => {
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'No pudimos verificar tu correo.',
        });
      });
  }, [uid, token, router]);

  const view: State =
    !uid || !token
      ? { status: 'error', message: 'El enlace está incompleto. Ábrelo nuevamente desde tu correo.' }
      : state;

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-live="polite">
        {view.status === 'loading' && (
          <>
            <span className={`${styles.icon} ${styles.spin}`}><FiLoader size={28} /></span>
            <h1 className={styles.title}>Verificando tu correo...</h1>
            <p className={styles.text}>Esto toma solo un momento.</p>
          </>
        )}

        {view.status === 'ok' && (
          <>
            <span className={`${styles.icon} ${styles.ok}`}><FiCheckCircle size={30} /></span>
            <h1 className={styles.title}>{view.message}</h1>
            <p className={styles.text}>
              {next === '/login'
                ? 'Inicia sesión para continuar. Te llevamos en un momento...'
                : next === '/form-per'
                  ? 'Ahora vamos a personalizar tu experiencia...'
                  : 'Te llevamos a FrameGym en un momento...'}
            </p>
            <Link className={styles.btn} href={next}>
              {next === '/login' ? 'Iniciar sesión' : next === '/form-per' ? 'Personalizar mi experiencia' : 'Ir a FrameGym'}
            </Link>
          </>
        )}

        {view.status === 'error' && (
          <>
            <span className={`${styles.icon} ${styles.err}`}><FiAlertTriangle size={28} /></span>
            <h1 className={styles.title}>No pudimos verificar tu correo</h1>
            <p className={styles.text}>{view.message}</p>
            <Link className={styles.btn} href="/mi-cuenta">Ir a Mi Cuenta</Link>
            <Link className={styles.link} href="/login">Iniciar sesión</Link>
          </>
        )}
      </section>
    </main>
  );
}

export default function VerificarCorreoPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmail />
    </Suspense>
  );
}
