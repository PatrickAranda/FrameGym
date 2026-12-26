'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './Clases.module.css';

/** Skeleton de /clases: cabecera con stats, clases activas y horario semanal. */
export default function ClasesSkeleton() {
  const col = { display: 'flex', flexDirection: 'column' as const, gap: 8 };
  const sectionHead = (titleW: number, right: React.ReactNode) => (
    <div className={styles.sectionTitleRow}>
      <div style={col}>
        <Bone w={titleW} h={22} r={7} />
        <Bone w="min(460px, 70vw)" h={13} />
      </div>
      {right}
    </div>
  );

  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando horario y clases">
      <div className={styles.mainContainer}>
        <header className={styles.editorialTopHeader}>
          <div>
            <Bone w={330} h={26} r={999} />
            <h1 className={styles.editorialTitle}>Horario de Clases y Sesiones.</h1>
            <p className={styles.editorialSubtitle}>
              Puedes inscribirte hasta en un <strong>máximo de 2 clases por día</strong>. Si cuentas
              con <strong>PLAN ADVANCE</strong>, solicita tus sesiones privadas 1 a 1 con tu Coach.
            </p>
          </div>
          <div className={styles.headerStatsRight}>
            {[150, 120].map((w, i) => (
              <div key={i} className={styles.miniStatBox} style={{ ...col, gap: 10 }}>
                <Bone w={w} h={11} />
                <Bone w={i === 0 ? 24 : 130} h={18} />
              </div>
            ))}
            <Bone w={258} h={54} r={12} />
          </div>
        </header>

        <section className={styles.upcomingSection}>
          {sectionHead(460, <Bone w={78} h={28} r={999} />)}
          <div className={styles.cardsGrid}>
            {times(3, (i) => (
              <div key={i} className={styles.classCard}>
                <div className={styles.classCardTop}>
                  <Bone w={110} h={24} r={999} />
                  <Bone w={80} h={22} r={999} />
                </div>
                <div className={styles.classCardBody} style={col}>
                  <Bone w="65%" h={18} />
                  <Bone w="45%" h={13} />
                  <Bone w="55%" h={12} />
                  <Bone w="50%" h={12} />
                </div>
                <div className={styles.quotaBarBox} style={col}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Bone w={60} h={11} />
                    <Bone w={40} h={11} />
                  </div>
                  <Bone h={8} r={999} />
                </div>
                <div className={styles.classCardFooter}><Bone h={42} r={10} /></div>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.scheduleSection}>
          {sectionHead(
            380,
            <div className={styles.weekNavGroup}>
              <Bone w={36} h={36} r={10} />
              <Bone w={110} h={36} r={10} />
              <Bone w={36} h={36} r={10} />
            </div>,
          )}
          <div className={styles.scheduleTableCard}>
            <div className={styles.scheduleGridHeader}>
              <div className={styles.timeCornerCell}>HORA</div>
              {times(6, (i) => (
                <div key={i} className={styles.dayHeaderCell} style={{ gap: 6 }}>
                  <Bone w={70} h={13} />
                  <Bone w={50} h={10} />
                </div>
              ))}
            </div>
            <div className={styles.scheduleGridBody}>
              {times(5, (row) => (
                <div key={row} className={styles.scheduleRow}>
                  <div className={styles.hourLabelCell}><Bone w={40} h={12} /></div>
                  {times(6, (c) => (
                    <div key={c} className={styles.scheduleCell}>
                      {(row + c) % 3 === 0 && <Bone h={46} r={10} />}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </SkeletonPage>
  );
}
