'use client';

import Bone from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './Micuenta.module.css';

/** Skeleton de /mi-cuenta: encabezado con foto y las tarjetas reales con sus títulos. */
export default function MiCuentaSkeleton() {
  const col = { display: 'flex', flexDirection: 'column' as const, gap: 14 };
  const rows = (n: number) => (
    <div style={col}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{ display: 'flex', gap: 16 }}>
          <Bone w={130} h={13} />
          <Bone w="45%" h={13} />
        </div>
      ))}
    </div>
  );
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando tu cuenta">
      <main className={styles.mainContent}>
        <div className={styles.pageHead}>
          <h1>Mi Cuenta</h1>
        </div>
        <div className={styles.layout}>
          <div className={`${styles.card} ${styles.heroCard}`}>
            <Bone w={124} h={124} r={62} />
            <div style={{ ...col, flex: 1 }}>
              <Bone w={110} h={11} />
              <Bone w="45%" h={28} />
              <Bone w="35%" h={14} />
              <div style={{ display: 'flex', gap: 8 }}>
                <Bone w={120} h={28} r={14} />
                <Bone w={140} h={28} r={14} />
              </div>
            </div>
          </div>
          <div className={styles.card}>
            <div className={styles.cardHead}><h3>Datos personales</h3></div>
            {rows(4)}
          </div>
          <div className={styles.card}>
            <div className={styles.cardHead}><h3>Acceso y seguridad</h3></div>
            {rows(2)}
            <Bone h={90} r={10} />
          </div>
          <div className={styles.card}>
            <div className={styles.cardHead}><h3>Membresía</h3></div>
            <Bone w="50%" h={26} />
            <Bone h={48} r={24} />
          </div>
          <div className={styles.card}>
            <div className={styles.cardHead}><h3>Eliminar cuenta</h3></div>
            <Bone h={13} />
            <Bone h={48} r={24} />
          </div>
        </div>
      </main>
    </SkeletonPage>
  );
}
