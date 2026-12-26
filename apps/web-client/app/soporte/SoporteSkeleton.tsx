'use client';

import Bone, { times } from '@/app/components/skeleton/Bone';
import SkeletonPage from '@/app/components/skeleton/SkeletonPage';
import styles from './Soporte.module.css';

/** Skeleton de /soporte: cabecera, resumen, formulario y listado. */
export default function SoporteSkeleton() {
  const col = { display: 'flex', flexDirection: 'column' as const, gap: 8 };
  const panelHeader = (kicker: string, title: string) => (
    <div className={styles.panelHeader}>
      <span className="fg-icon-badge"><Bone w={18} h={18} r={5} /></span>
      <div>
        <span className={styles.kicker}>{kicker}</span>
        <h2 className={styles.panelTitle}>{title}</h2>
      </div>
    </div>
  );
  return (
    <SkeletonPage className={styles.pageContainer} label="Cargando soporte">
      <main className={styles.contentWrapper}>
        <header className={styles.pageHeader}>
          <div>
            <span className={styles.kicker}>Espacio atleta</span>
            <h1 className={styles.title}>Centro de Soporte</h1>
            <p className={styles.subtitle}>
              Envía consultas, reclamos o apelaciones y revisa el estado de tus trámites de membresía.
            </p>
          </div>
          <Bone w={38} h={38} r={10} />
        </header>

        <section className={styles.statsRow}>
          {times(4, (i) => (
            <div key={i} className={`fg-gradient-card ${styles.statCard}`}>
              <span className="fg-icon-badge"><Bone w={18} h={18} r={5} /></span>
              <span style={col}>
                <Bone w={28} h={22} />
                <Bone w={80} h={10} />
              </span>
            </div>
          ))}
        </section>

        <div className={styles.layoutGrid}>
          <section className={styles.panel}>
            {panelHeader('Nueva solicitud', '¿En qué te ayudamos?')}
            <div className={styles.form}>
              <div className={styles.formGroup}>
                <Bone w={40} h={11} />
                <div className={styles.tipoGrid}>{times(4, (i) => <Bone key={i} h={42} r={10} />)}</div>
              </div>
              <div className={styles.formGroup}>
                <Bone w={50} h={11} />
                <Bone h={46} r={10} />
              </div>
              <div className={styles.formGroup}>
                <Bone w={80} h={11} />
                <Bone h={124} r={10} />
              </div>
              <Bone h={48} r={10} />
            </div>
          </section>

          <section className={styles.panel}>
            {panelHeader('Historial', 'Mis solicitudes')}
            <Bone h={44} r={12} />
            <div className={styles.filtersBar}>
              <Bone h={40} r={10} />
              <Bone w={170} h={40} r={10} />
              <Bone w={150} h={40} r={10} />
            </div>
            <div className={styles.ticketsGrid}>
              {times(3, (i) => (
                <div key={i} className={`fg-gradient-card ${styles.card}`}>
                  <div className={styles.cardHeader}>
                    <span className={`fg-icon-badge ${styles.cardIcon}`}><Bone w={17} h={17} r={5} /></span>
                    <div className={styles.cardMeta}>
                      <Bone w={120} h={10} />
                      <Bone w={80} h={10} />
                    </div>
                    <Bone w={96} h={24} r={999} />
                  </div>
                  <Bone w="65%" h={16} style={{ marginBottom: 10 }} />
                  <div style={col}>
                    <Bone h={11} />
                    <Bone w="85%" h={11} />
                  </div>
                  <div className={styles.responseArea}><Bone h={48} r={10} /></div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </SkeletonPage>
  );
}
