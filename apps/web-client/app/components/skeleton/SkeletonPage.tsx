'use client';

import type { ReactNode } from 'react';
import { auth } from '@/lib/firebase';
import Navbar from '@/app/components/Navbar';

/**
 * Envoltorio común de los skeletons de página: Navbar real + contenido con
 * aria-busy. `className` debe ser el pageContainer de la página.
 */
export default function SkeletonPage({
  className,
  label,
  children,
  withNavbar = true,
}: {
  className?: string;
  label: string;
  children: ReactNode;
  withNavbar?: boolean;
}) {
  return (
    <div className={className} aria-busy="true">
      {withNavbar && <Navbar onLogout={() => auth.signOut()} />}
      <span
        role="status"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

/** Aviso visible sobre un skeleton (ej. validación de pago en Webpay). */
export function SkeletonNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '0.85rem 1.1rem',
        marginBottom: '1.5rem',
        borderRadius: 12,
        background: 'var(--fg-badge-bg)',
        border: '1px solid var(--fg-badge-border)',
        color: 'var(--fg-gold)',
        fontSize: '0.85rem',
        fontWeight: 800,
        letterSpacing: 0.4,
      }}
    >
      <span className="fg-skeleton-dot" />
      {children}
    </div>
  );
}
