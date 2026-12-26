'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './Progreso.module.css';

/** Skeleton de /progreso: cabecera, tarjeta de perfil, pestañas, KPIs y gráfico. */
export default function ProgresoSkeleton() {
  const col = { display: 'flex', flexDirection: 'column' as const, gap: 8 };
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando progreso">
      <div className={styles.mainContainer}>
        <header className={styles.editorialTopHeader}>
          <div>
            <h1 className={styles.editorialTitle}>Tu progreso, en perspectiva.</h1>
            <p className={styles.editorialSubtitle}>
              Cada registro cuenta. Observa tu evolución y compara tus cambios.
            </p>
          </div>
          <Bone w={174} h={46} r={10} />
        </header>

        <section className={styles.sophisticatedProfileCard}>
          <div className={styles.profileCardLeft}>
            <div className={styles.avatarContainer}><Bone w="100%" h="100%" circle /></div>
            <div className={styles.profileIdentity} style={{ ...col, gap: 12 }}>
              <div className={styles.nameRow}>
                <Bone w={200} h={26} r={7} />
                <Bone w={110} h={16} />
                <Bone w={150} h={26} r={999} />
              </div>
              <Bone w={240} h={13} />
              <Bone w={360} h={11} />
            </div>
          </div>
          <div className={styles.profileCardRight} style={{ ...col, alignItems: 'flex-end' }}>
            <Bone w={140} h={42} r={10} />
            <Bone w={90} h={11} />
          </div>
        </section>

        <nav className={styles.tabsNavigation} style={{ gap: 28, paddingBottom: 14 }}>
          {[130, 130, 160, 90].map((w, i) => <Bone key={i} w={w} h={16} />)}
        </nav>

        <div className={styles.sectionBlock}>
          <div className={styles.workoutsPreviewAboveKpis}>
            <div className={styles.sectionHeaderBar}>
              <div className={styles.sectionTitleGroup}>
                <Bone w={26} h={26} r={6} />
                <Bone w={250} h={22} r={7} />
                <Bone w={150} h={24} r={6} />
              </div>
              <Bone w={112} h={40} r={999} />
            </div>
            <div className={styles.emptyWorkoutsBanner}>
              <Bone w={34} h={34} r={8} />
              <div style={{ ...col, flex: 1 }}>
                <Bone w="45%" h={14} />
                <Bone w="75%" h={12} />
              </div>
              <Bone w={122} h={40} r={10} />
            </div>
          </div>

          <div className={styles.sectionHeaderBar}>
            <div className={styles.sectionTitleGroup}>
              <Bone w={200} h={24} r={7} />
              <Bone w={124} h={24} r={6} />
            </div>
            <Bone w={174} h={32} r={8} />
          </div>

          <div className={styles.kpiCardsGrid}>
            {times(4, (i) => (
              <div key={i} className={styles.kpiCard}>
                <div className={styles.kpiCardTop}>
                  <Bone w={110} h={14} />
                  <Bone w={14} h={14} r={4} />
                </div>
                <div className={styles.kpiValueBig}><Bone w={120} h={34} r={8} /></div>
                <div className={styles.kpiCardBottom} style={col}>
                  <Bone w={60} h={13} />
                  <Bone w={120} h={10} />
                </div>
              </div>
            ))}
          </div>

          <div className={styles.chartAndRecordsGrid}>
            <div className={styles.chartPanelCard}>
              <div className={styles.chartCardHeader}>
                <div style={col}>
                  <Bone w={280} h={18} />
                  <Bone w={200} h={11} />
                </div>
                <Bone w={150} h={36} r={8} />
              </div>
              <div className={styles.svgChartWrapper}><Bone h={240} r={12} /></div>
            </div>
            <div className={styles.recentRecordsCard}>
              <div className={styles.recentRecordsHeader}>
                <Bone w={150} h={18} />
                <Bone w={70} h={22} r={6} />
              </div>
              {times(5, (i) => (
                <div key={i} className={styles.recordsMiniRow}>
                  <Bone w={80} h={12} />
                  <Bone w={60} h={12} />
                  <Bone w={50} h={12} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
