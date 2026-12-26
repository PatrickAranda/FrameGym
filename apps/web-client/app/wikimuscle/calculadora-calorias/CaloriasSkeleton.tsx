'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import tools from '../_components/WikiTools.module.css';
import styles from './Calorias.module.css';

/** Skeleton de la calculadora de calorías: formulario + panel de resultado. */
export default function CaloriasSkeleton() {
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando calculadora de calorías">
      <main className={styles.mainContent}>
        <div className={styles.layout}>
          <div className={`${tools.toolCard} ${styles.calculatorContainer}`}>
            <div className={tools.toolHeader}>
              <Bone w={54} h={54} r={16} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Bone w={140} h={10} />
                <Bone w="70%" h={28} />
                <Bone w="90%" h={12} />
              </div>
            </div>
            <Bone h={170} r={16} />
            <Bone w={160} h={12} style={{ margin: '28px 0 14px' }} />
            <Bone h={46} r={14} />
            <div className={styles.inputGrid}>
              {times(3, (i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Bone w={80} h={12} />
                  <Bone h={56} r={14} />
                </div>
              ))}
            </div>
            <Bone w={200} h={12} style={{ margin: '28px 0 14px' }} />
            <div className={styles.activityGrid}>{times(5, (i) => <Bone key={i} h={110} r={14} />)}</div>
            <Bone w={140} h={12} style={{ margin: '28px 0 14px' }} />
            <div className={styles.goalGrid}>{times(5, (i) => <Bone key={i} h={84} r={14} />)}</div>
            <Bone h={54} r={14} style={{ marginTop: 24 }} />
          </div>
          <div className={`${tools.toolCard} ${styles.resultPanel}`}>
            <div className={styles.emptyResult}>
              <Bone w={112} h={112} circle />
              <Bone w="70%" h={18} />
              <Bone w="80%" h={12} />
              {times(3, (i) => <Bone key={i} w="85%" h={40} r={12} />)}
            </div>
          </div>
        </div>
      </main>
    </SkeletonPage>
  );
}
