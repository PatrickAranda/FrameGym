'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './Comunidad.module.css';

/** Skeleton de /comunidad: feed de entrenos + columna de perfil, rutinas y sugeridos. */
export default function ComunidadSkeleton() {
  const col = { display: 'flex', flexDirection: 'column' as const, gap: 7 };

  const post = (key: number) => (
    <article key={key} className={styles.hevyPostCard}>
      <div className={styles.postAuthorHeader}>
        <div className={styles.authorClickGroup}>
          <Bone w={44} h={44} circle />
          <div style={col}>
            <Bone w={110} h={14} />
            <Bone w={150} h={11} />
          </div>
        </div>
      </div>
      <Bone w={200} h={20} r={7} style={{ margin: '14px 0 12px' }} />
      <div className={styles.postStatsStrip}>
        {times(2, (i) => (
          <div key={i} style={col}>
            <Bone w={60} h={11} />
            <Bone w={56} h={15} />
          </div>
        ))}
      </div>
      <Bone h={400} r={14} style={{ marginTop: 16 }} />
      <div className={styles.cardDivider} />
      <div className={styles.previewExercisesStack}>
        {times(2, (i) => (
          <div key={i} className={styles.previewExerciseRow}>
            <Bone w={42} h={42} circle />
            <Bone w="60%" h={14} />
          </div>
        ))}
      </div>
    </article>
  );

  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando comunidad">
      <main className={styles.mainContainer}>
        <div className={styles.hevyTwoColLayout}>
          <div className={styles.leftFeedColumn}>
            <div className={styles.feedHeaderBar}>
              <h1 className={styles.sectionPageTitle}>Inicio</h1>
              <div className={styles.feedHeaderRightActions}>
                <Bone w={234} h={38} r={10} />
                <Bone w={172} h={38} r={10} />
              </div>
            </div>
            {times(2, post)}
          </div>

          <aside className={styles.rightSideColumn}>
            <div className={styles.myProfileCard}>
              <div style={{ ...col, alignItems: 'center', gap: 10, width: '100%' }}>
                <Bone w={74} h={74} circle />
                <Bone w={120} h={16} style={{ marginTop: 6 }} />
                <Bone w={90} h={12} />
                <Bone w={210} h={13} />
              </div>
              <div className={styles.profileStatsRow3}>
                {times(3, (i) => (
                  <div key={i} style={{ ...col, alignItems: 'center' }}>
                    <Bone w={80} h={11} />
                    <Bone w={20} h={16} />
                  </div>
                ))}
              </div>
              <Bone h={42} r={10} />
            </div>

            <div className={styles.savedRoutinesSideCard}>
              <div className={styles.savedRoutinesHeader} style={{ ...col, alignItems: 'flex-start' }}>
                <Bone w={150} h={10} />
                <Bone w={120} h={18} />
              </div>
              <div className={styles.compactCardsGrid}>
                {times(3, (i) => (
                  <div key={i} className={styles.gradientRoutineCard}>
                    <div className={styles.routineCardLeft}>
                      <div className={styles.yellowDumbbellBadge}><Bone w={18} h={18} r={5} /></div>
                      <Bone w={90} h={14} />
                    </div>
                    <Bone w={48} h={26} r={999} />
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.suggestedAthletesCard}>
              <h3>Atletas sugeridos</h3>
              <div className={styles.suggestedAthletesStack}>
                {times(3, (i) => (
                  <div key={i} className={styles.suggestedItemRow}>
                    <div className={styles.suggestedItemLeft}>
                      <Bone w={40} h={40} circle />
                      <div style={col}>
                        <Bone w={120} h={13} />
                        <Bone w={90} h={10} />
                      </div>
                    </div>
                    <Bone w={50} h={13} />
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </SkeletonPage>
  );
}
