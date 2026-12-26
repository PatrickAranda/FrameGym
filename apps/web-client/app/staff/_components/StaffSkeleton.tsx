'use client';

import { useRouter } from 'next/navigation';
import { FiGrid } from 'react-icons/fi';
import NavbarStaff from '@/app/components/NavbarStaff';
import Bone, { times } from '@/app/components/skeleton/Bone';
import { auth } from '@/lib/firebase';

/**
 * Skeleton de página completa del Espacio del Coach: sidebar real, cabecera
 * real y huesos con la forma del dashboard (KPIs, gráfico, agenda y alumnos).
 * Reutiliza las clases globales .adm-skel-* del panel admin (admin-ui.css).
 */
export default function StaffSkeleton() {
  const router = useRouter();
  return (
    <div className="adm-skel-layout" aria-busy="true">
      <NavbarStaff
        activeTab="dashboard"
        onSelectTab={() => {}}
        staffName="Coach FrameGym"
        branchName="Cargando sede..."
        branchLocation="Un momento"
        onLogout={async () => {
          await auth.signOut();
          router.push('/login');
        }}
      />
      <div className="adm-skel-viewport">
        <header className="adm-skel-header">
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <FiGrid size={22} />
            </span>
            <div className="adm-skel-heading">
              <span>Mi espacio › Dashboard</span>
              <h1>Espacio del Coach</h1>
            </div>
          </div>
          <Bone w={220} h={38} r={10} />
        </header>

        <main className="adm-skel-content">
          <span role="status" className="adm-sr-only">
            Cargando el espacio del coach
          </span>

          <div className="adm-skel-row">
            <div className="adm-skel-col" style={{ flex: 1, gap: 8 }}>
              <Bone w="40%" h={22} />
              <Bone w="65%" h={12} />
            </div>
            <Bone w={160} h={38} r={10} />
          </div>

          <div className="adm-skel-kpis" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            {times(4, (i) => (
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

          <div className="adm-skel-split" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
            <div className="adm-skel-card adm-skel-col">
              <Bone w={220} h={18} />
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 220 }}>
                {times(12, (i) => (
                  <Bone
                    key={i}
                    h={`${30 + ((i * 37) % 60)}%`}
                    r="8px 8px 3px 3px"
                    style={{ flex: '1 1 0', width: 'auto', minWidth: 0 }}
                  />
                ))}
              </div>
            </div>
            <div className="adm-skel-card adm-skel-col" style={{ alignItems: 'center' }}>
              <Bone w="60%" h={14} />
              <Bone w={120} h={120} circle />
              <Bone w="70%" h={12} />
              <Bone w="50%" h={10} />
            </div>
          </div>

          <div className="adm-skel-split">
            {times(2, (c) => (
              <div key={c} className="adm-skel-card adm-skel-col">
                <Bone w={220} h={18} />
                {times(4, (i) => (
                  <div key={i} className="adm-skel-ticket">
                    <Bone w={44} h={44} r={10} />
                    <div className="adm-skel-col" style={{ flex: 1, gap: 8 }}>
                      <Bone w="45%" h={13} />
                      <Bone w="70%" h={10} />
                    </div>
                    <Bone w={70} h={24} r={999} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
