'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../../../lib/firebase';
import {
  isMembershipActive,
  isStaffRole,
  tourDoneStorageKey,
  tourStepStorageKey,
} from './socioAccess';

export type SocioAccessStatus = 'loading' | 'anon' | 'ready';

export interface SocioAccess {
  status: SocioAccessStatus;
  uid: string;
  nombre: string;
  hasMembership: boolean;
  isStaff: boolean;
  /** true cuando el socio ya vio (o se saltó) el tour de bienvenida. */
  tourDone: boolean;
  markTourDone: () => Promise<void>;
}

const noop = async () => {};

const SocioAccessContext = createContext<SocioAccess>({
  status: 'loading',
  uid: '',
  nombre: '',
  hasMembership: false,
  isStaff: false,
  tourDone: true,
  markTourDone: noop,
});

export function useSocioAccess(): SocioAccess {
  return useContext(SocioAccessContext);
}

function readLocalTourDone(uid: string): boolean {
  try {
    return localStorage.getItem(tourDoneStorageKey(uid)) === '1';
  } catch {
    return false;
  }
}

/**
 * Escucha en vivo el documento users/{uid}: así, cuando el socio paga su
 * membresía, las secciones se desbloquean y el tour parte sin recargar.
 */
export default function SocioAccessProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [state, setState] = useState<Omit<SocioAccess, 'markTourDone'>>({
    status: 'loading',
    uid: '',
    nombre: '',
    hasMembership: false,
    isStaff: false,
    tourDone: true,
  });

  useEffect(() => {
    let unsubUser: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      try {
        unsubUser?.();
      } catch {}
      unsubUser = null;

      if (!user) {
        setState({
          status: 'anon',
          uid: '',
          nombre: '',
          hasMembership: false,
          isStaff: false,
          tourDone: true,
        });
        return;
      }

      const uid = user.uid;
      setState((prev) => ({ ...prev, status: 'loading', uid }));

      unsubUser = onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          const u = snap.data() || {};
          setState({
            status: 'ready',
            uid,
            nombre: String(u.nombre || user.displayName || '').trim(),
            hasMembership: isMembershipActive(u.planName, u.vencimiento),
            isStaff: isStaffRole(u.role || u.rol),
            tourDone:
              u.onboarding?.tourSocioCompletado === true ||
              readLocalTourDone(uid),
          });
        },
        () => {
          // Sin lectura no bloqueamos a nadie por error.
          setState({
            status: 'ready',
            uid,
            nombre: String(user.displayName || ''),
            hasMembership: true,
            isStaff: false,
            tourDone: true,
          });
        },
      );
    });

    return () => {
      unsubAuth();
      try {
        unsubUser?.();
      } catch {}
    };
  }, []);

  const markTourDone = useCallback(async () => {
    const uid = state.uid;
    if (!uid) return;
    try {
      localStorage.setItem(tourDoneStorageKey(uid), '1');
      sessionStorage.removeItem(tourStepStorageKey(uid));
    } catch {}
    setState((prev) => ({ ...prev, tourDone: true }));
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          onboarding: {
            tourSocioCompletado: true,
            tourSocioCompletadoEn: serverTimestamp(),
          },
        },
        { merge: true },
      );
    } catch (err) {
      // Queda guardado en este navegador aunque falle Firestore.
      console.error('No se pudo guardar el fin del tour:', err);
    }
  }, [state.uid]);

  const value = useMemo(() => ({ ...state, markTourDone }), [state, markTourDone]);

  return (
    <SocioAccessContext.Provider value={value}>
      {children}
    </SocioAccessContext.Provider>
  );
}
