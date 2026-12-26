'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './UserExercises.module.css';

/** Skeleton del listado de ejercicios por grupo muscular. */
export default function EjerciciosSkeleton({ title }: { title?: string }) {
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando ejercicios">
      <main className={styles.mainContent}>
        <div className={styles.topBar}>
          <Bone w={210} h={52} r={999} />
          <Bone w={260} h={14} />
        </div>
        <div className={styles.headerSection}>
          {title ? <h1 className={styles.pageTitle}>{title}</h1> : <Bone w={360} h={44} r={8} />}
          <p className={styles.pageSubtitle}>
            Descubre los mejores ejercicios seleccionados para potenciar esta zona muscular.
          </p>
        </div>
        <div className={styles.grid}>
          {times(6, (i) => (
            <div key={i} className={styles.card} style={{ cursor: 'default' }}>
              <Bone w="100%" h="100%" r={0} />
              <div className={styles.cardContent} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Bone w="70%" h={20} />
                <Bone w={60} h={4} r={2} />
              </div>
            </div>
          ))}
        </div>
      </main>
    </SkeletonPage>
  );
}
