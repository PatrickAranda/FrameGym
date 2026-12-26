'use client';

import { Sparkles } from 'lucide-react';
import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './GruposMusculares.module.css';

/** Skeleton del atlas: panel de diagnóstico + escenario del modelo anatómico. */
export default function AtlasSkeleton() {
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando atlas muscular">
      <main className={styles.mainContent}>
        <div className={styles.infoSection}>
          <div className={styles.badgeHeader}>
            <Sparkles size={14} /> ESCÁNER BIOMECÁNICO FRAMEGYM
          </div>
          <h1 className={styles.title}>
            ATLAS <span>INTERACTIVO</span>
          </h1>
          <p className={styles.subtitle}>
            Selecciona cualquier zona muscular sobre el modelo anatómico o en el panel rápido para abrir su
            biblioteca de ejercicios con técnica detallada.
          </p>
          <div className={styles.infoPanel}>
            <div className={styles.infoPanelTop}>
              <Bone w={190} h={24} r={999} />
              <Bone w={100} h={12} />
            </div>
            <Bone w="60%" h={22} style={{ margin: '14px 0 10px' }} />
            <Bone h={12} />
            <Bone w="80%" h={12} style={{ marginTop: 8 }} />
          </div>
          <div className={styles.quickSelectBox}>
            <Bone w={260} h={13} />
            <div className={styles.chipsGrid}>
              {[96, 84, 80, 92, 76, 88, 100, 70].map((w, i) => <Bone key={i} w={w} h={34} r={10} />)}
            </div>
          </div>
        </div>
        <div className={styles.bodySection}>
          <div className={styles.scannerStage}>
            <div className={styles.viewLabelsRow}>
              <span className={styles.viewLabelBadge}>VISTA ANTERIOR · FRONTAL</span>
              <span className={styles.viewLabelBadge}>VISTA POSTERIOR · DORSAL</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12%', padding: '30px 0' }}>
              {times(2, (i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                  <Bone w={46} h={52} r={999} />
                  <Bone w={120} h={170} r={40} />
                  <div style={{ display: 'flex', gap: 10 }}>
                    <Bone w={44} h={190} r={22} />
                    <Bone w={44} h={190} r={22} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </SkeletonPage>
  );
}
