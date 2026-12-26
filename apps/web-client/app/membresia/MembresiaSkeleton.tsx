'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage, { SkeletonNotice } from '@/app/components/skeleton/SkeletonPage';
import styles from './Membresia.module.css';

/** Skeleton de /membresia: barra de vencimiento, plan actual y próximos cobros. */
export default function MembresiaSkeleton({ notice }: { notice?: string }) {
  const col = { display: 'flex', flexDirection: 'column' as const, gap: 10 };
  return (
    <SkeletonPage className={styles.pageContainer} label={notice || 'Cargando membresía'}>
      <main className={styles.mainContent}>
        {notice && <SkeletonNotice>{notice}</SkeletonNotice>}
        <h1 className={styles.pageTitle}>MEMBRESIA</h1>

        <div className={styles.topSection}>
          <div className={styles.statusCard}>
            <div className={styles.statusHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Bone w={210} h={16} />
                <Bone w={120} h={22} r={6} />
                <Bone w={130} h={26} r={6} />
              </div>
              <Bone w={148} h={30} r={999} />
            </div>
            <div className={styles.progressBarBg}>
              <Bone w="75%" h="100%" r={999} />
            </div>
          </div>
        </div>

        <div className={styles.currentPlanContainer}>
          <div className={styles.infoGroup}>
            {[120, 110, 160].map((w, i) => (
              <div key={i} className={styles.infoRow} style={col}>
                <Bone w={w} h={12} />
                <Bone w={w + 20} h={18} />
              </div>
            ))}
            <div className={styles.infoRow} style={{ ...col, flexBasis: '100%' }}>
              <Bone w={170} h={12} />
              <Bone w="min(480px, 80%)" h={18} />
            </div>
            <Bone w={300} h={56} r={999} />
          </div>
        </div>

        <section className={styles.billingSection}>
          <div className={styles.sectionTitle}>
            <Bone w={420} h={30} r={8} />
          </div>
          <div className={styles.upcomingGrid}>
            {times(4, (i) => (
              <div key={i} className={styles.upcomingCard}>
                <div className={styles.upcomingCardTop}>
                  <Bone w={110} h={30} r={999} />
                  <Bone w={96} h={24} />
                </div>
                <div className={styles.upcomingPlanName}><Bone w={140} h={14} /></div>
                <div className={styles.upcomingDatesBox} style={col}>
                  <Bone h={12} />
                  <Bone w="70%" h={12} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </SkeletonPage>
  );
}
