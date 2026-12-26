'use client';

import type { ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/NavbarAdmin';
import Bone, { times } from '@/app/components/skeleton/Bone';

type Layout = 'cards' | 'table' | 'split' | 'tickets';

interface AdminSkeletonProps {
  /** Texto para lectores de pantalla. */
  label: string;
  /** Subtítulo y título reales de la sección (se muestran mientras carga). */
  sub: string;
  title: string;
  icon: ComponentType<{ size?: number }>;
  kpis?: number;
  layout?: Layout;
}

/**
 * Skeleton de página completa para las vistas admin: sidebar real, cabecera
 * real y huesos con la misma forma que el contenido (KPIs, tabla, tarjetas...).
 * Usa las clases globales .adm-skel-* de app/admin/admin-ui.css.
 */
export default function AdminSkeleton({
  label,
  sub,
  title,
  icon: Icon,
  kpis = 0,
  layout = 'table',
}: AdminSkeletonProps) {
  const router = useRouter();
  return (
    <div className="adm-skel-layout" aria-busy="true">
      <NavbarAdmin onLogout={() => router.push('/login')} />
      <div className="adm-skel-viewport">
        <header className="adm-skel-header">
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <Icon size={22} />
            </span>
            <div className="adm-skel-heading">
              <span>{sub}</span>
              <h1>{title}</h1>
            </div>
          </div>
          <Bone w={140} h={38} r={10} />
        </header>

        <main className="adm-skel-content">
          <span role="status" className="adm-sr-only">
            {label}
          </span>

          {kpis > 0 && (
            <div className="adm-skel-kpis" style={{ gridTemplateColumns: `repeat(${kpis}, minmax(0, 1fr))` }}>
              {times(kpis, (i) => (
                <div key={i} className="adm-skel-card adm-skel-kpi">
                  <div className="adm-skel-row">
                    <Bone w={40} h={40} r={11} />
                    <Bone w={58} h={20} r={999} />
                  </div>
                  <Bone w="50%" h={11} />
                  <Bone w="65%" h={30} r={8} />
                  <Bone w="80%" h={10} />
                </div>
              ))}
            </div>
          )}

          {layout === 'table' && (
            <div className="adm-skel-card">
              <div className="adm-skel-row" style={{ marginBottom: 18 }}>
                <Bone w={220} h={16} />
                <Bone w={260} h={38} r={10} />
              </div>
              {times(7, (i) => (
                <div key={i} className="adm-skel-tr">
                  <Bone w={38} h={38} circle />
                  <Bone w="22%" h={12} />
                  <Bone w="18%" h={12} />
                  <Bone w="14%" h={12} />
                  <Bone w={80} h={24} r={999} />
                </div>
              ))}
            </div>
          )}

          {layout === 'cards' && (
            <>
              <div className="adm-skel-card adm-skel-row">
                <Bone w={260} h={38} r={10} />
                <Bone w={160} h={38} r={10} />
              </div>
              <div className="adm-skel-grid">
                {times(6, (i) => (
                  <div key={i} className="adm-skel-card adm-skel-col">
                    <Bone w="100%" h={130} r={12} />
                    <Bone w="70%" h={14} />
                    <Bone w="45%" h={11} />
                    <div className="adm-skel-row">
                      <Bone w={70} h={24} r={999} />
                      <Bone w={60} h={30} r={8} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {layout === 'split' && (
            <div className="adm-skel-split">
              <div className="adm-skel-card adm-skel-col">
                <Bone w={200} h={18} />
                {times(5, (i) => (
                  <div key={i} className="adm-skel-col" style={{ gap: 8 }}>
                    <Bone w={120} h={10} />
                    <Bone w="100%" h={42} r={10} />
                  </div>
                ))}
                <Bone w={180} h={44} r={10} />
              </div>
              <div className="adm-skel-card adm-skel-col">
                <Bone w={180} h={18} />
                {times(6, (i) => (
                  <div key={i} className="adm-skel-tr">
                    <Bone w={44} h={44} r={10} />
                    <Bone w="40%" h={12} />
                    <Bone w={70} h={24} r={999} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {layout === 'tickets' && (
            <div className="adm-skel-card adm-skel-col">
              <div className="adm-skel-row">
                {times(4, (i) => (
                  <Bone key={i} w={130} h={34} r={999} />
                ))}
              </div>
              {times(5, (i) => (
                <div key={i} className="adm-skel-ticket">
                  <div className="adm-skel-col" style={{ flex: 1, gap: 8 }}>
                    <Bone w="35%" h={14} />
                    <Bone w="70%" h={11} />
                    <Bone w="50%" h={11} />
                  </div>
                  <Bone w={96} h={26} r={999} />
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/** Filas de skeleton para listas/tablas dentro de una vista ya cargada. */
export function SkeletonRows({ rows = 5, avatar = true }: { rows?: number; avatar?: boolean }) {
  return (
    <div className="adm-skel-col" aria-hidden="true" style={{ gap: 0 }}>
      {times(rows, (i) => (
        <div key={i} className="adm-skel-tr">
          {avatar && <Bone w={38} h={38} circle />}
          <Bone w="28%" h={12} />
          <Bone w="20%" h={12} />
          <Bone w="12%" h={12} />
          <Bone w={80} h={24} r={999} />
        </div>
      ))}
    </div>
  );
}

/** Tarjetas de skeleton para grillas (anuncios, máquinas, dietas...). */
export function SkeletonCards({ count = 6, media = true }: { count?: number; media?: boolean }) {
  return (
    <>
      {times(count, (i) => (
        <div key={i} className="adm-skel-card adm-skel-col" aria-hidden="true">
          {media && <Bone w="100%" h={120} r={12} />}
          <Bone w="70%" h={14} />
          <Bone w="90%" h={10} />
          <Bone w="45%" h={10} />
          <div className="adm-skel-row">
            <Bone w={70} h={24} r={999} />
            <Bone w={60} h={30} r={8} />
          </div>
        </div>
      ))}
    </>
  );
}
