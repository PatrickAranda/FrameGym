'use client';

import Bone from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import { AnunciosSkeleton } from '@/app/components/AnunciosUsuarios';
import { MisClasesInicioSkeleton } from '@/app/components/MisClasesInicio';
import styles from './Dashboard.module.css';

/** Skeleton de /dashboard: saludo, tablón de anuncios y banner de la tienda. */
export default function DashboardSkeleton() {
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando perfil">
      <main className={styles.mainContent}>
        <div className={styles.textWrapper}>
          <h1 className={styles.pageTitle}>
            HOLA,{' '}
            <Bone w={220} h="0.8em" r={8} style={{ display: 'inline-block', verticalAlign: 'middle' }} />
          </h1>
          <p className={styles.subtitle}>¡Bienvenido de vuelta al entrenamiento! 💪</p>
        </div>
        <AnunciosSkeleton />
        <MisClasesInicioSkeleton />
        <section className={styles.bannerWrapper}>
          <div className={styles.bannerContainer}><Bone w="100%" h="100%" r={0} /></div>
        </section>
      </main>
    </SkeletonPage>
  );
}
