'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import tools from '../_components/WikiTools.module.css';
import styles from './CalculadoraIMC.module.css';

/** Skeleton de la calculadora de IMC: formulario + gráfico de peso ideal. */
export default function ImcSkeleton() {
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando calculadora de IMC">
      <main className={styles.mainContent}>
        <div className={styles.contentWrapper}>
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
            <Bone w={140} h={12} style={{ margin: '28px 0 14px' }} />
            <div className={styles.inputGroup}>
              {times(2, (i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Bone w={90} h={12} />
                  <Bone h={56} r={14} />
                </div>
              ))}
            </div>
            <Bone h={54} r={14} style={{ marginTop: 24 }} />
          </div>
          <div className={`${tools.toolCard} ${styles.chartCard}`}>
            <div className={styles.chartHeader}>
              <Bone w={42} h={42} r={12} />
              <Bone w="60%" h={18} />
            </div>
            <Bone h={46} r={14} />
            <Bone h={64} r={14} style={{ margin: '16px 0 14px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {times(7, (i) => <Bone key={i} h={26} r={8} />)}
            </div>
          </div>
        </div>
      </main>
    </SkeletonPage>
  );
}
