'use client';

import { useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { useSocioAccess } from './SocioAccessProvider';
import { isLockedSection, isSocioPath } from './socioAccess';
import MembershipLock from './MembershipLock';
import WelcomeTour from './WelcomeTour';

/**
 * Decide qué capa ve el socio en la página actual:
 * - Sin membresía activa, en una sección bloqueada: la pantalla de bloqueo.
 * - Con membresía y sin haber visto el tour: el tour de bienvenida (una vez).
 */
export default function SocioOnboarding() {
  const pathname = usePathname();
  const { status, uid, nombre, hasMembership, isStaff, tourDone, markTourDone } =
    useSocioAccess();

  const finish = useCallback(() => {
    void markTourDone();
  }, [markTourDone]);

  if (isStaff || status === 'anon') return null;

  if (isLockedSection(pathname)) {
    if (status === 'loading') return <MembershipLock checking />;
    if (!hasMembership) return <MembershipLock />;
  }

  if (status === 'ready' && hasMembership && !tourDone && uid && isSocioPath(pathname)) {
    return <WelcomeTour key={uid} uid={uid} nombre={nombre} onFinish={finish} />;
  }

  return null;
}
