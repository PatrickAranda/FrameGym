'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './Rutinas.module.css';

/** Skeleton de /rutinas: mismas tarjetas y columnas que la vista real. */
export default function RutinasSkeleton() {
  const routineCard = (key: number, withActions: boolean) => (
    <div key={key} className={styles.gradientRoutineCard}>
      <div className={styles.routineCardLeft}>
        <div className={styles.yellowDumbbellBadge}><Bone w={18} h={18} r={5} /></div>
        <div className={styles.routineCardInfo} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Bone w={80} h={13} />
          <Bone w={110} h={10} />
        </div>
      </div>
      <div className={styles.routineCardActions}>
        {withActions ? times(3, (i) => <Bone key={i} w={26} h={26} circle />) : <Bone w={46} h={26} r={999} />}
      </div>
    </div>
  );

  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando rutinas">
      <main className={styles.mainContainer}>
        <section className={styles.topRoutinesDeck}>
          {times(2, (col) => (
            <div key={col} className={styles.deckColumnCard}>
              <div className={styles.deckHeaderRow}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <Bone w={150} h={10} />
                  <Bone w={140} h={20} />
                </div>
                {col === 0 ? <Bone w={134} h={36} r={10} /> : <Bone w={34} h={34} r={10} />}
              </div>
              <div className={styles.compactCardsGrid}>
                {times(3, (i) => routineCard(i, col === 0))}
              </div>
            </div>
          ))}
        </section>

        <section className={styles.hevyWorkspaceGrid}>
          <div className={styles.hevyMainColumn}>
            <div className={styles.hevyTopActionHeader}>
              <div className={styles.hevyBackTitleGroup}>
                <h1>Crear nueva rutina</h1>
              </div>
              <Bone w={146} h={44} r={10} />
            </div>
            <div className={styles.hevyTitleBlock}>
              <div className={styles.hevyLabelRow}>
                <label>Título de la rutina</label>
                <Bone w={96} h={11} />
              </div>
              <Bone h={54} r={10} />
            </div>
            <div className={styles.hevyEmptyBuilderBox}>
              <Bone w={40} h={40} r={10} />
              <Bone w={170} h={16} style={{ marginTop: 6 }} />
              <Bone w="min(420px, 80%)" h={12} />
              <Bone w="min(260px, 60%)" h={12} />
            </div>
          </div>

          <aside className={styles.hevySidebarColumn}>
            <div className={styles.hevySummaryCompactCard}>
              <div className={styles.hevySummaryCompactLeft} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Bone w={90} h={16} />
                <div style={{ display: 'flex', gap: 22 }}>
                  {times(3, (i) => (
                    <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <Bone w={60} h={10} />
                      <Bone w={28} h={16} />
                    </div>
                  ))}
                </div>
              </div>
              <Bone w={52} h={52} r={12} />
            </div>

            <div className={styles.hevyLibraryCard}>
              <div className={styles.hevyLibraryHeader}>
                <Bone w={100} h={16} />
                <Bone w={150} h={12} />
              </div>
              <div className={styles.hevyLibraryFilters}>
                <Bone h={38} r={8} />
                <Bone h={38} r={8} />
                <Bone h={38} r={8} />
              </div>
              <div className={styles.hevyLibraryScrollList}>
                {times(6, (i) => (
                  <div key={i} className={styles.hevyLibraryItemRow}>
                    <Bone w={24} h={24} circle />
                    <Bone w={40} h={40} circle />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                      <Bone w="70%" h={12} />
                      <Bone w="40%" h={10} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </section>
      </main>
    </SkeletonPage>
  );
}
