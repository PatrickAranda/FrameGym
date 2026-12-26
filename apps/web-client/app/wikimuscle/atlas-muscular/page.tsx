'use client';

import { useEffect, useState, MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '../../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import Navbar from '../../components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import styles from './GruposMusculares.module.css';
import { Dumbbell, Sparkles, ArrowRight, Activity } from 'lucide-react';
import AtlasSkeleton from './AtlasSkeleton';

type MuscleInfo = {
  group: string;
  name: string;
  zone: string;
  description: string;
  route: string;
};

const muscleData: Record<string, MuscleInfo> = {
  // --- CABEZA Y CUELLO ---
  'head': { group: 'head', name: 'Cabeza', zone: 'Tren Superior · Craneal', description: 'Músculos craneales y estabilizadores cervicales.', route: '/wikimuscle/ejercicios/head' },
  'face': { group: 'head', name: 'Rostro', zone: 'Tren Superior · Craneal', description: 'Zona facial y soporte cervical superior.', route: '/wikimuscle/ejercicios/head' },
  'neck': { group: 'neck', name: 'Cuello', zone: 'Tren Superior · Cervical', description: 'Esternocleidomastoideo y flexores cervicales.', route: '/wikimuscle/ejercicios/neck' },
  'nape': { group: 'traps', name: 'Trapecios', zone: 'Tren Superior · Espalda Alta', description: 'Elevación, rotación y retracción escapular.', route: '/wikimuscle/ejercicios/traps' },
  'head-back': { group: 'head', name: 'Cabeza', zone: 'Tren Superior · Craneal', description: 'Región occipital y soporte cervical.', route: '/wikimuscle/ejercicios/head' },

  // --- TRAPECIOS (FRONTALES Y POSTERIORES SEPARADOS DE HOMBROS) ---
  'trap-front-left': { group: 'traps', name: 'Trapecios', zone: 'Tren Superior · Espalda Alta', description: 'Porción superior del trapecio; elevación y soporte escapular.', route: '/wikimuscle/ejercicios/traps' },
  'trap-front-right': { group: 'traps', name: 'Trapecios', zone: 'Tren Superior · Espalda Alta', description: 'Porción superior del trapecio; elevación y soporte escapular.', route: '/wikimuscle/ejercicios/traps' },
  'clavicule-right': { group: 'traps', name: 'Trapecios', zone: 'Tren Superior · Espalda Alta', description: 'Porción superior y media del trapecio; estabilidad de cintura escapular.', route: '/wikimuscle/ejercicios/traps' },
  'clavicule-left': { group: 'traps', name: 'Trapecios', zone: 'Tren Superior · Espalda Alta', description: 'Porción superior y media del trapecio; estabilidad de cintura escapular.', route: '/wikimuscle/ejercicios/traps' },

  // --- HOMBROS (SOLO DELTOIDES, SIN TRAPECIO) ---
  'shoulder-left': { group: 'shoulders', name: 'Hombros (Deltoides)', zone: 'Tren Superior · Empuje', description: 'Deltoides anterior, lateral y posterior para abducción y press.', route: '/wikimuscle/ejercicios/shoulders' },
  'shoulder-right': { group: 'shoulders', name: 'Hombros (Deltoides)', zone: 'Tren Superior · Empuje', description: 'Deltoides anterior, lateral y posterior para abducción y press.', route: '/wikimuscle/ejercicios/shoulders' },

  // --- PECHO ---
  'chest-left': { group: 'pectoral', name: 'Pectorales', zone: 'Tren Superior · Torso Frontal', description: 'Pectoral mayor (clavicular, esternal y costal) para empuje horizontal.', route: '/wikimuscle/ejercicios/pectoral' },
  'chest-right': { group: 'pectoral', name: 'Pectorales', zone: 'Tren Superior · Torso Frontal', description: 'Pectoral mayor (clavicular, esternal y costal) para empuje horizontal.', route: '/wikimuscle/ejercicios/pectoral' },

  // --- BRAZOS (BÍCEPS Y TRÍCEPS PUROS) ---
  'arm-left': { group: 'biceps', name: 'Bíceps Braquial', zone: 'Tren Superior · Tracción', description: 'Cabeza larga, cabeza corta y braquial anterior para flexión de codo.', route: '/wikimuscle/ejercicios/biceps' },
  'arm-right': { group: 'biceps', name: 'Bíceps Braquial', zone: 'Tren Superior · Tracción', description: 'Cabeza larga, cabeza corta y braquial anterior para flexión de codo.', route: '/wikimuscle/ejercicios/biceps' },
  'armback-left': { group: 'triceps', name: 'Tríceps Braquial', zone: 'Tren Superior · Empuje', description: 'Cabeza larga, lateral y medial; constituyen el 60% del volumen del brazo.', route: '/wikimuscle/ejercicios/triceps' },
  'armback-right': { group: 'triceps', name: 'Tríceps Braquial', zone: 'Tren Superior · Empuje', description: 'Cabeza larga, lateral y medial; constituyen el 60% del volumen del brazo.', route: '/wikimuscle/ejercicios/triceps' },

  // --- ANTEBRAZOS (FRONTALES Y POSTERIORES) ---
  'forearm-left': { group: 'forearms-front', name: 'Antebrazos', zone: 'Tren Superior · Agarre', description: 'Braquiorradial, flexores y extensores de la muñeca.', route: '/wikimuscle/ejercicios/forearms-front' },
  'forearm-right': { group: 'forearms-front', name: 'Antebrazos', zone: 'Tren Superior · Agarre', description: 'Braquiorradial, flexores y extensores de la muñeca.', route: '/wikimuscle/ejercicios/forearms-front' },
  'forearm-back-left': { group: 'forearms-front', name: 'Antebrazos', zone: 'Tren Superior · Agarre', description: 'Extensores posteriores del antebrazo y braquiorradial.', route: '/wikimuscle/ejercicios/forearms-front' },
  'forearm-back-right': { group: 'forearms-front', name: 'Antebrazos', zone: 'Tren Superior · Agarre', description: 'Extensores posteriores del antebrazo y braquiorradial.', route: '/wikimuscle/ejercicios/forearms-front' },
  'elbow-left': { group: 'elbows', name: 'Articulación del Codo', zone: 'Tren Superior · Articular', description: 'Estabilización de tendones flexores y extensores.', route: '/wikimuscle/ejercicios/elbows' },
  'elbow-right': { group: 'elbows', name: 'Articulación del Codo', zone: 'Tren Superior · Articular', description: 'Estabilización de tendones flexores y extensores.', route: '/wikimuscle/ejercicios/elbows' },

  // --- TRONCO ---
  'belly': { group: 'abs', name: 'Abdominales y Core', zone: 'Zona Media · Core', description: 'Recto abdominal, transverso y oblicuos para transferencia de fuerza.', route: '/wikimuscle/ejercicios/abs' },
  'belly-left': { group: 'abs', name: 'Abdominales y Oblicuos', zone: 'Zona Media · Core', description: 'Oblicuos externos e internos para estabilidad rotacional.', route: '/wikimuscle/ejercicios/abs' },
  'belly-right': { group: 'abs', name: 'Abdominales y Oblicuos', zone: 'Zona Media · Core', description: 'Oblicuos externos e internos para estabilidad rotacional.', route: '/wikimuscle/ejercicios/abs' },
  'ribs-left': { group: 'abs', name: 'Serratos y Core', zone: 'Zona Media · Core', description: 'Serrato anterior y oblicuos superiores.', route: '/wikimuscle/ejercicios/abs' },
  'ribs-right': { group: 'abs', name: 'Serratos y Core', zone: 'Zona Media · Core', description: 'Serrato anterior y oblicuos superiores.', route: '/wikimuscle/ejercicios/abs' },

  // --- ESPALDA ---
  'back-right': { group: 'lats', name: 'Dorsales (Amplitud)', zone: 'Tren Superior · Cadena Posterior', description: 'Dorsal ancho y redondo mayor para tracción vertical y remos.', route: '/wikimuscle/ejercicios/lats' },
  'back-left': { group: 'lats', name: 'Dorsales (Amplitud)', zone: 'Tren Superior · Cadena Posterior', description: 'Dorsal ancho y redondo mayor para tracción vertical y remos.', route: '/wikimuscle/ejercicios/lats' },
  'column': { group: 'spine', name: 'Erectores Espinales', zone: 'Tren Superior · Columna', description: 'Soporte postural y rigidez axial de la espalda media.', route: '/wikimuscle/ejercicios/spine' },
  'loin': { group: 'lower-back', name: 'Zona Lumbar', zone: 'Zona Media · Cadena Posterior', description: 'Cuadrado lumbar y erectores bajos clave en sentadilla y peso muerto.', route: '/wikimuscle/ejercicios/lower-back' },

  // --- PIERNAS (CUÁDRICEPS, FEMORALES AISLADOS, GLÚTEOS, ADUCTORES Y GEMELOS) ---
  'thigh-left': { group: 'quads', name: 'Cuádriceps', zone: 'Tren Inferior · Dominante de Rodilla', description: 'Recto femoral, vasto lateral, medial e intermedio.', route: '/wikimuscle/ejercicios/quads' },
  'thigh-right': { group: 'quads', name: 'Cuádriceps', zone: 'Tren Inferior · Dominante de Rodilla', description: 'Recto femoral, vasto lateral, medial e intermedio.', route: '/wikimuscle/ejercicios/quads' },
  'leg-left': { group: 'hamstrings', name: 'Femorales (Isquiosurales)', zone: 'Tren Inferior · Cadena Posterior', description: 'Bíceps femoral, semitendinoso y semimembranoso (sección alta posterior).', route: '/wikimuscle/ejercicios/hamstrings' },
  'leg-right': { group: 'hamstrings', name: 'Femorales (Isquiosurales)', zone: 'Tren Inferior · Cadena Posterior', description: 'Bíceps femoral, semitendinoso y semimembranoso (sección alta posterior).', route: '/wikimuscle/ejercicios/hamstrings' },
  'buttock': { group: 'glutes', name: 'Glúteos', zone: 'Tren Inferior · Dominante de Cadera', description: 'Glúteo mayor, medio y menor para extensión y potencia de cadera.', route: '/wikimuscle/ejercicios/glutes' },
  'innerthigh-left': { group: 'adductors', name: 'Aductores', zone: 'Tren Inferior · Estabilidad Interna', description: 'Aductor mayor, largo y corto; fundamentales en sentadilla profunda.', route: '/wikimuscle/ejercicios/adductors' },
  'innerthigh-right': { group: 'adductors', name: 'Aductores', zone: 'Tren Inferior · Estabilidad Interna', description: 'Aductor mayor, largo y corto; fundamentales en sentadilla profunda.', route: '/wikimuscle/ejercicios/adductors' },
  'knee-left': { group: 'knees', name: 'Estabilidad de Rodilla', zone: 'Tren Inferior · Articular', description: 'Tendón rotuliano y musculatura periarticular.', route: '/wikimuscle/ejercicios/knees' },
  'knee-right': { group: 'knees', name: 'Estabilidad de Rodilla', zone: 'Tren Inferior · Articular', description: 'Tendón rotuliano y musculatura periarticular.', route: '/wikimuscle/ejercicios/knees' },
  'calf-left': { group: 'calves', name: 'Gemelos y Sóleo', zone: 'Tren Inferior · Pantorrilla', description: 'Gastrocnemio y sóleo para flexión plantar y explosividad.', route: '/wikimuscle/ejercicios/calves' },
  'calf-right': { group: 'calves', name: 'Gemelos y Sóleo', zone: 'Tren Inferior · Pantorrilla', description: 'Gastrocnemio y sóleo para flexión plantar y explosividad.', route: '/wikimuscle/ejercicios/calves' },
  'calf-back-left': { group: 'calves', name: 'Gemelos y Sóleo', zone: 'Tren Inferior · Pantorrilla Posterior', description: 'Cabeza medial y lateral del gastrocnemio y sóleo.', route: '/wikimuscle/ejercicios/calves' },
  'calf-back-right': { group: 'calves', name: 'Gemelos y Sóleo', zone: 'Tren Inferior · Pantorrilla Posterior', description: 'Cabeza medial y lateral del gastrocnemio y sóleo.', route: '/wikimuscle/ejercicios/calves' },
};

const QUICK_MUSCLE_CHIPS = [
  { group: 'pectoral', label: 'Pectorales', route: '/wikimuscle/ejercicios/pectoral' },
  { group: 'lats', label: 'Dorsales', route: '/wikimuscle/ejercicios/lats' },
  { group: 'shoulders', label: 'Hombros', route: '/wikimuscle/ejercicios/shoulders' },
  { group: 'biceps', label: 'Bíceps', route: '/wikimuscle/ejercicios/biceps' },
  { group: 'triceps', label: 'Tríceps', route: '/wikimuscle/ejercicios/triceps' },
  { group: 'abs', label: 'Abdominales', route: '/wikimuscle/ejercicios/abs' },
  { group: 'quads', label: 'Cuádriceps', route: '/wikimuscle/ejercicios/quads' },
  { group: 'hamstrings', label: 'Femorales', route: '/wikimuscle/ejercicios/hamstrings' },
  { group: 'glutes', label: 'Glúteos', route: '/wikimuscle/ejercicios/glutes' },
  { group: 'calves', label: 'Gemelos', route: '/wikimuscle/ejercicios/calves' },
  { group: 'traps', label: 'Trapecios', route: '/wikimuscle/ejercicios/traps' },
  { group: 'forearms-front', label: 'Antebrazos', route: '/wikimuscle/ejercicios/forearms-front' },
];

export default function AtlasMuscularPage() {
  const router = useRouter();
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const [activeInfo, setActiveInfo] = useState<MuscleInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) router.push('/login');
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [router]);

  const handleLogout = async () => {
    try {
      await auth.signOut();
      router.push('/login');
    } catch (error) {
      console.error(error);
      showToast('Error al cerrar sesión', 'error');
    }
  };

  const handleMouseOver = (e: MouseEvent<SVGSVGElement>) => {
    const target = e.target as HTMLElement;
    const id = target.id;
    const info = muscleData[id];

    if (info) {
      setHoveredGroup(info.group);
      setActiveInfo(info);
    } else {
      setHoveredGroup(null);
      setActiveInfo(null);
    }
  };

  const handleMouseLeave = () => {
    setHoveredGroup(null);
    setActiveInfo(null);
  };

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    const target = e.target as HTMLElement;
    const id = target.id;
    const info = muscleData[id];

    if (info && info.route && info.route !== '#') {
      router.push(info.route);
    }
  };

  const handleChipHover = (group: string) => {
    setHoveredGroup(group);
    const match = Object.values(muscleData).find((m) => m.group === group) || null;
    setActiveInfo(match);
  };

  const getMuscleClass = (id: string) => {
    const info = muscleData[id];
    if (!info) return styles.staticBodyPart;
    if (hoveredGroup === info.group) {
      return `${styles.musclePath} ${styles.activeMuscle}`;
    }
    return styles.musclePath;
  };

  if (loading) {
    return (
      <AtlasSkeleton />
    );
  }

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />

      <main className={`${styles.mainContent} fg-page-enter`}>
        {/* SECCIÓN IZQUIERDA: PANEL DIAGNÓSTICO E INTERACCIÓN */}
        <div className={styles.infoSection}>
          <div className={styles.badgeHeader}>
            <Sparkles size={14} /> ESCÁNER BIOMECÁNICO FRAMEGYM
          </div>

          <h1 className={styles.title}>
            ATLAS <span>INTERACTIVO</span>
          </h1>
          <p className={styles.subtitle}>
            Selecciona cualquier zona muscular sobre el modelo anatómico o en el panel rápido para abrir su biblioteca de ejercicios con técnica detallada.
          </p>

          {/* Tarjeta dinámica del músculo activo */}
          <div className={`${styles.infoPanel} ${activeInfo ? styles.infoPanelActive : ''}`}>
            <div className={styles.infoPanelTop}>
              <span className={styles.zoneTag}>
                <Activity size={13} />
                {activeInfo ? activeInfo.zone : 'SISTEMA MUSCULAR COMPLETO'}
              </span>
              <span className={styles.statusIndicator}>
                {activeInfo ? '● OBJETIVO DETECTADO' : '● EN ESPERA'}
              </span>
            </div>

            {activeInfo ? (
              <>
                <h2 className={styles.muscleName}>{activeInfo.name}</h2>
                <p className={styles.muscleDescription}>{activeInfo.description}</p>
                <div className={styles.clickPrompt}>
                  <span>Haz clic en el músculo para ver sus ejercicios</span>
                  <ArrowRight size={16} />
                </div>
              </>
            ) : (
              <>
                <h2 className={styles.muscleName} style={{ color: 'var(--fg-text)' }}>
                  EXPLORA EL CUERPO
                </h2>
                <p className={styles.muscleDescription}>
                  Pasa el cursor sobre la vista frontal o posterior del cuerpo humano para iluminar cada cadena muscular de forma aislada.
                </p>
              </>
            )}
          </div>

          {/* Selector rápido por chips */}
          <div className={styles.quickSelectBox}>
            <span className={styles.quickSelectTitle}>
              <Dumbbell size={14} /> Acceso directo por grupo muscular:
            </span>
            <div className={styles.chipsGrid}>
              {QUICK_MUSCLE_CHIPS.map((chip) => (
                <button
                  key={chip.group}
                  type="button"
                  className={`${styles.muscleChip} ${
                    hoveredGroup === chip.group ? styles.muscleChipActive : ''
                  }`}
                  onMouseEnter={() => handleChipHover(chip.group)}
                  onMouseLeave={handleMouseLeave}
                  onClick={() => router.push(chip.route)}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* SECCIÓN DERECHA: CÁPSULA ANATÓMICA MEJORADA */}
        <div className={styles.bodySection}>
          <div className={styles.scannerStage}>
            <div className={styles.viewLabelsRow}>
              <span className={styles.viewLabelBadge}>VISTA ANTERIOR · FRONTAL</span>
              <span className={styles.viewLabelBadge}>VISTA POSTERIOR · DORSAL</span>
            </div>

            <div className={styles.ambientGlow} />

            <svg
              className={styles.humanBodySvg}
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 68.587668 92.604164"
              onMouseOver={handleMouseOver}
              onMouseLeave={handleMouseLeave}
              onClick={handleClick}
            >
              <defs>
                <linearGradient id="muscleBaseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#26334d" />
                  <stop offset="50%" stopColor="#1b253b" />
                  <stop offset="100%" stopColor="#111827" />
                </linearGradient>

                <linearGradient id="muscleActiveGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="50%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>

                <filter id="goldGlowFilter" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="0" stdDeviation="1.2" floodColor="#fbbf24" floodOpacity="0.85" />
                </filter>
              </defs>

              {/* CABEZA Y CUELLO */}
              <path id="head" className={getMuscleClass('head')} d="m 11.671635,6.3585449 -0.0482,-2.59085 4.20648,-2.46806 4.42769,2.95361 -0.0405,1.94408 0.24197,-3.34467 -2.03129,-2.31103004 -2.84508,-0.51629 -2.20423,0.52915 -1.9363,2.63077004 z" />
              <path id="face" className={getMuscleClass('face')} d="m 19.748825,6.7034949 0.0203,-2.20747 -3.96689,-2.7637 -3.74099,2.23559 -0.006,2.63528 -0.60741,0.0403 0.27408,1.82447 0.97635,0.33932 0.44244,2.1802901 1.82222,2.06556 2.03518,-0.0607 1.79223,-1.94408 0.35957,-2.2406601 0.97616,-0.33932 0.25159,-1.78416 z" />
              <path id="neck" className={getMuscleClass('neck')} d="m 13.304665,11.910505 1.64975,2.35202 0.74426,2.62159 -1.73486,-1.38354 -0.86649,-2.97104 z m 5.08047,0 -1.64975,2.35202 -0.74538,2.62234 1.73486,-1.38354 0.86649,-2.97104 z" />

              {/* TRAPECIOS FRONTALES (Separados de los hombros para el punto 5) */}
              <path id="trap-front-left" className={getMuscleClass('trap-front-left')} d="m 19.047795,13.248365 3.55748,1.97916 0.72653,-0.35074 z m -0.107,0.43288 -0.37119,1.73073 2.1846,0.53561 1.40116,-0.49436 z" />
              <path id="trap-front-right" className={getMuscleClass('trap-front-right')} d="m 12.624785,13.248365 -3.5574599,1.97916 -0.72653,-0.35074 z m 0.107,0.43288 0.37119,1.73073 -2.18459,0.53561 -1.4011499,-0.49436 z" />

              {/* HOMBROS AISLADOS (Solo Deltoides, sin iluminar el trapecio) */}
              <path id="shoulder-left" className={getMuscleClass('shoulder-left')} d="m 22.922305,15.657195 0.75814,-0.41 2.40806,1.66799 1.17364,1.50707 0.62662,1.5626 -0.0464,3.70194 -1.3284,-1.72153 0.0407,-2.59376 -0.48842,-0.50049 c 0,0 -3.09778,-3.19058 -3.14371,-3.21401 z m -0.2409,0.10873 c -0.001,0.0525 3.32987,3.54733 3.32987,3.54733 l 0.10067,3.10396 -1.15426,-1.97782 -2.22547,-0.94804 -1.56576,-2.88481 z" />
              <path id="shoulder-right" className={getMuscleClass('shoulder-right')} d="m 8.7502951,15.657195 -0.75814,-0.41 -2.40806,1.66799 -1.17364,1.50707 -0.62662,1.56259 0.0464,3.70195 1.3284,-1.72153 -0.0407,-2.59376 0.48843,-0.5005 c 0,0 3.09777,-3.19057 3.1437,-3.214 z m 0.2409,0.10873 c 0.002,0.0525 -3.32987,3.54733 -3.32987,3.54733 l -0.10067,3.10396 1.15426,-1.97782 2.22547,-0.94804 1.5657499,-2.88481 z" />

              {/* BÍCEPS */}
              <path id="arm-left" className={getMuscleClass('arm-left')} d="m 27.621665,30.814715 -0.33838,1.70499 -1.81932,-2.54418 -0.6629,-1.26895 z m -2.85271,-2.6096 c -0.0259,-0.0144 -0.0536,-0.0254 -0.0824,-0.0324 l -1.48333,-4.95503 1.00456,-2.08428 1.65511,1.74532 2.23034,6.67667 0.0415,0.93739 c -1.06528,-0.84215 -2.18962,-1.60679 -3.36434,-2.28803 z m 1.6945,-5.75654 1.64893,6.43421 -0.36469,-4.92266 z" />
              <path id="arm-right" className={getMuscleClass('arm-right')} d="m 4.0746451,30.814715 0.33838,1.70499 1.81931,-2.54418 0.66289,-1.26895 z m 2.8527,-2.6096 c 0.0259,-0.0144 0.0536,-0.0254 0.0824,-0.0324 l 1.48332,-4.95503 -1.00455,-2.08428 -1.65509,1.74532 -2.23034,6.67667 -0.0415,0.93739 c 1.06528,-0.84215 2.18961,-1.60679 3.36433,-2.28803 z m -1.6945,-5.75654 -1.64891,6.43421 0.36468,-4.92266 z" />

              {/* ANTEBRAZOS FRONTALES */}
              <path id="forearm-left" className={getMuscleClass('forearm-left')} d="m 26.955425,32.969125 1.30083,10.28927 -1.10778,0.01 -1.89387,-7.99609 0.19174,-4.53719 z m 1.21978,-1.94971 -0.58729,2.58635 1.11876,9.15614 0.55849,-0.21663 0.2304,-6.77018 z" />
              <path id="forearm-right" className={getMuscleClass('forearm-right')} d="m 4.5752651,32.969125 -1.30083,10.28927 1.10778,0.01 1.89387,-7.99609 -0.19174,-4.53719 z m -1.21978,-1.94971 0.58728,2.58635 -1.11875,9.15614 -0.55849,-0.21663 -0.2304,-6.77018 z" />

              {/* PECHO */}
              <path id="chest-left" className={getMuscleClass('chest-left')} d="m 20.337455,17.085495 1.72942,3.09103 1.89346,0.94785 -1.15295,0.90662 -0.90604,2.63773 -2.09968,0.86537 -3.34524,-1.655 0.83425,-6.50527 z" />
              <path id="chest-right" className={getMuscleClass('chest-right')} d="m 11.351215,17.085495 -1.7294199,3.09103 -1.89346,0.94785 1.15295,0.90662 0.90586,2.63773 2.0996699,0.86537 3.34636,-1.655 -0.83462,-6.50527 z" />

              {/* ABDOMEN */}
              <path id="belly-left" className={getMuscleClass('belly-left')} d="m 19.641935,34.707615 1.81341,-1.36479 0.15748,1.83347 1.28642,2.37338 -1.98044,2.73652 -1.03109,0.16554 -0.37026,-3.88816 z" />
              <path id="ribs-left" className={getMuscleClass('ribs-left')} d="m 19.288925,26.151995 -3.11202,-1.40604 0.0937,2.27965 2.80119,1.43603 z m 1.93471,1.66849 -1.29355,0.7212 0.14997,-1.70898 z m -1.05303,-1.63718 2.47968,-1.03241 -0.9336,2.52093 z m 1.53164,1.73729 -1.69005,1.03372 -0.28871,2.0678 1.64975,-1.07533 z m -2.91143,1.10421 -0.0622,1.62387 -2.30308,-0.49961 -0.12448,-2.21722 z m -0.1556,2.4045 0.0311,1.99844 -2.20953,0.59391 -0.0311,-3.1227 z m 2.65459,-0.98535 -1.48383,1.03372 -0.20622,2.10905 1.64862,-1.32355 z" />
              <path id="belly-right" className={getMuscleClass('belly-right')} d="m 12.045985,34.707615 -1.81341,-1.36479 -0.15748,1.83347 -1.2856799,2.37432 1.9804499,2.73595 1.03109,0.16554 0.37119,-3.88721 z" />
              <path id="belly" className={getMuscleClass('belly')} d="m 15.636055,44.919735 -0.60647,-5.91209 -0.015,-3.84879 -2.18479,-1.07533 -0.24746,7.03017 z m 0.41581,-5.7e-4 0.60628,-5.91209 0.0154,-3.84915 2.18404,-1.07515 0.24746,7.03017 z" />
              <path id="ribs-right" className={getMuscleClass('ribs-right')} d="m 12.399365,26.152365 3.11202,-1.40603 -0.0937,2.27965 -2.80138,1.4364 z m -1.93508,1.6685 1.29355,0.72139 -0.14997,-1.70899 z m 1.05303,-1.637 -2.4793099,-1.03259 0.93361,2.52148 z m -1.5316399,1.73729 1.6900499,1.03372 0.28871,2.06743 -1.64881,-1.07515 z m 2.9114199,1.10421 0.0623,1.62387 2.30327,-0.49961 0.12448,-2.21703 z m 0.15561,2.40432 -0.0309,1.99844 2.20973,0.59353 0.0311,-3.1227 z m -2.6546,-0.98516 1.48384,1.0339 0.20622,2.10905 -1.64975,-1.32355 z" />

              {/* CUÁDRICEPS */}
              <path id="thigh-left" className={getMuscleClass('thigh-left')} d="m 23.419015,50.399125 -0.15504,4.75091 -2.40263,6.60949 0.7362,1.90021 2.36401,-8.34435 z m -0.58154,-11.60825 -0.15485,4.00722 1.31793,7.93154 0.61977,-6.40308 z m -0.38731,5.12268 -2.75152,6.07258 -0.62015,4.87425 1.16232,6.85771 2.51886,-6.98144 0.15504,-7.18764 z" />
              <path id="thigh-right" className={getMuscleClass('thigh-right')} d="m 8.2694651,50.399125 0.15504,4.75053 2.4026299,6.60968 -0.73638,1.90021 -2.3640099,-8.34435 z m 0.58117,-11.60768 0.15503,4.00684 -1.31754,7.93154 -0.61978,-6.40308 z m 0.38769,5.1223 2.7515099,6.07239 0.61997,4.87425 -1.16232,6.85771 -2.5190499,-6.98163 -0.15504,-7.18801 z" />

              {/* ADUCTORES */}
              <path id="innerthigh-left" className={getMuscleClass('innerthigh-left')} d="m 22.063225,39.369605 v 4.21363 l -2.94574,5.82511 -1.86027,5.78349 0.19365,-4.0072 z m -3.24944,13.42596 -0.0649,0.15467 -1.21294,2.90207 0.78325,7.18803 1.23619,-0.66122 -1.0714,-6.69272 z" />
              <path id="innerthigh-right" className={getMuscleClass('innerthigh-right')} d="m 9.6258251,39.369415 v 4.21363 l 2.9451699,5.8253 1.86028,5.78349 -0.19366,-4.0072 z m 3.2488699,13.42559 0.0647,0.15485 1.21294,2.90207 -0.78307,7.18803 -1.23618,-0.66102 1.0714,-6.69273 z" />

              {/* PIES FRONTALES (Visibles en el modelo anatómico pero desactivados) */}
              <path id="feet-left" className={styles.staticBodyPart} d="m 17.255895,87.868445 0.1243,3.45228 0.28983,1.20638 h 0.87136 l 0.24897,-0.83181 0.29058,-0.0416 -0.0624,0.83181 1.09914,-0.33332 0.29058,-0.16629 1.24444,-0.27033 0.0416,-0.97748 -1.20319,-2.03743 -0.82974,-1.0399 -2.03294,-0.83181 z" />
              <path id="right-feet" className={styles.staticBodyPart} d="m 14.433335,87.868265 -0.12448,3.45228 -0.29058,1.20637 h -0.87118 l -0.24877,-0.83181 -0.29059,-0.0416 0.0623,0.83181 -1.09934,-0.33333 -0.29058,-0.16629 -1.2448,-0.27033 -0.0412,-0.97747 1.2031899,-2.03781 0.82975,-1.04009 2.03294,-0.83181 z" />

              {/* GEMELOS FRONTALES */}
              <path id="calf-left" className={getMuscleClass('calf-left')} d="m 18.251375,70.441125 0.29058,0.91486 0.6224,3.8681 0.0829,5.15733 -0.87136,5.03304 0.0412,-6.44714 -0.91242,-2.57848 -0.12561,-2.82837 z m 1.9915,2.32915 -0.20753,7.73637 -1.65949,6.23904 1.80478,-0.853 3.00816,-10.83583 -1.03727,-6.82095 z" />
              <path id="calf-right" className={getMuscleClass('calf-right')} d="m 13.437675,70.440945 -0.29058,0.91486 -0.62241,3.86828 -0.0829,5.15733 0.87174,5.03304 -0.0418,-6.44714 0.91298,-2.57848 0.1243,-2.82837 z m -1.99151,2.32914 0.20735,7.73637 1.65968,6.23904 -1.80497,-0.85299 -3.0079799,-10.83584 1.03728,-6.82095 z" />

              {/* RODILLAS */}
              <path id="knee-left" className={getMuscleClass('knee-left')} d="m 21.404635,64.784375 0.1243,1.12295 -0.87118,1.08171 -0.29058,1.70599 -0.58116,0.24933 -0.49774,-2.57866 -0.33182,-0.91486 0.29058,-0.58247 z m -3.85853,0.0832 0.6224,1.74685 1.3273,2.57867 -0.33182,2.37095 -0.95423,-2.66209 -0.78738,-1.49734 z m 4.97811,-2.37039 -0.95423,5.11609 0.62241,-0.33295 0.49773,1.66381 z" />
              <path id="knee-right" className={getMuscleClass('knee-right')} d="m 10.284405,64.784375 -0.12448,1.12295 0.87118,1.08171 0.29058,1.70599 0.58116,0.24933 0.49774,-2.57866 0.33182,-0.91486 -0.29058,-0.58247 z m 3.85854,0.0832 -0.62241,1.74685 -1.32767,2.57867 0.33182,2.37095 0.95423,-2.66209 0.78832,-1.4964 z m -4.9786799,-2.37058 0.9542299,5.11609 -0.6223999,-0.33313 -0.49793,1.6638 z" />

              {/* CODOS Y MANOS FRONTALES (Manos visibles pero desactivadas) */}
              <path id="elbow-right" className={getMuscleClass('elbow-right')} d="m 3.2054751,27.370125 0.005,3.09419 -0.57959,1.91184 -0.54539,-2.41185 z" />
              <path id="hand-right" className={styles.staticBodyPart} d="m 4.3904451,43.563145 -1.5198,0.0506 -0.76631,-0.67112 -1.21261996,2.15767 -0.86245,3.32873 0.49386,0.22113 0.59814996,-2.20238 0.50016,0.25356 -0.35639,2.49422 0.62382,0.24345 -0.41402,-2.49194 0.55839,0.17851 -0.2262,2.76603 0.76938,0.32268 0.25788,-2.86764 0.4578,-0.0181 0.16611,2.65239 0.65997,0.2633 0.0712,-4.56643 0.34158,-0.19428 1.35316,1.68367 0.32832,-0.34354 -0.72644,-2.0551 z" />
              <path id="elbow-left" className={getMuscleClass('elbow-left')} d="m 28.325215,27.370125 -0.005,3.09419 0.57959,1.91184 0.54538,-2.41185 z" />
              <path id="hands-left" className={styles.staticBodyPart} d="m 27.140245,43.563145 1.5198,0.0506 0.76631,-0.67111 1.21262,2.15766 0.86245,3.32873 -0.49386,0.22113 -0.59815,-2.20238 -0.50016,0.25356 0.35639,2.49422 -0.62382,0.24345 -0.41402,-2.49194 -0.55839,0.17851 0.2262,2.76603 -0.76938,0.32268 -0.25788,-2.86764 -0.4578,-0.0181 -0.16611,2.6524 -0.65997,0.26329 -0.0712,-4.56643 -0.34158,-0.19428 -1.35316,1.68368 -0.32832,-0.34355 0.72644,-2.0551 z" />

              {/* CABEZA Y TRAPECIO POSTERIOR */}
              <path id="head-back" className={getMuscleClass('head-back')} d="m 48.157455,6.3585449 0.44208,-0.14964 0.16111,0.16427 1.48163,4.0475101 2.32401,1.45118 2.39971,-1.52387 0.97577,-3.6896901 0.52752,-0.55908 0.23367,0.0981 0.24198,-3.34467 -2.03129,-2.31103004 -2.84509,-0.51629 -2.20422,0.52915 -1.93631,2.63077004 z" />
              <path id="nape" className={getMuscleClass('nape')} d="m 52.369695,12.105075 -2.35767,-1.55045 -1.47119,-3.9514301 -0.60741,0.0403 0.27409,1.82447 0.97635,0.33932 0.7613,2.2157201 0.33017,1.06849 0.0895,2.14894 1.16448,0.008 0.10563,-0.70833 0.54716,-0.0606 z m 1.01793,1.47595 0.23768,0.64982 1.38107,-0.004 0.01,-2.38784 0.25971,-0.79061 0.57215,-2.1698001 0.76359,-0.41018 0.25158,-1.78416 -0.62859,0.0193 -1.08488,3.8998101 -2.39725,1.46684 0.2768,1.48507 z" />

              {/* TRÍCEPS AISLADOS (Solo parte superior del brazo posterior, sin antebrazo ni mano) */}
              <path id="armback-left" className={getMuscleClass('armback-left')} d="m 43.185645,27.069445 0.4297,-1.4164 1.30458,-1.68577 -1.39393,-2.96155 -2.28367,0.92162 -1.83567,1.7467 -0.53524,1.78673 0.27068,4.30806 z" />
              <path id="armback-right" className={getMuscleClass('armback-right')} d="m 61.657445,27.250625 -0.32785,-1.05121 -1.27383,-2.05489 1.38708,-2.96476 2.28579,0.91634 1.83971,1.74245 0.53937,1.78549 -0.26073,4.30868 z" />

              {/* ANTEBRAZOS POSTERIORES (Separados del Tríceps) */}
              <path id="forearm-back-left" className={getMuscleClass('forearm-back-left')} d="m 39.739695,42.247185 -1.43509,-0.746 -0.30622,-7.00985 c 0,0 0.64359,-2.77938 0.63694,-3.06274 l 0.6093,-1.21924 3.62552,-2.56583 -0.68276,1.9919 0.41561,4.74788 -1.80402,7.69727 z" />
              <path id="forearm-back-right" className={getMuscleClass('forearm-back-right')} d="m 65.278235,42.412425 1.43335,-0.74932 0.29002,-7.01054 c 0,0 -0.65,-2.77789 -0.64401,-3.06126 l -0.61212,-1.21783 -3.98124,-2.57566 1.0222,1.93525 -0.38967,4.82212 1.8218,7.69308 z" />

              {/* MANOS POSTERIORES (Visibles pero desactivadas) */}
              <path id="hand-back-left" className={styles.staticBodyPart} d="m 40.716955,42.424835 -1.5182,0.0863 -0.78184,-0.65295 -1.16168,2.1855 -0.78414,3.34805 0.49892,0.20949 0.54632,-2.2158 0.50597,0.24175 -0.29779,2.5019 0.62936,0.22875 0.35546,-2.50096 0.56242,0.16536 -0.16126,2.77057 0.77674,0.30455 0.19056,-2.87291 0.45724,-0.0289 0.22827,2.64778 0.66597,0.24774 -0.0359,-4.56685 0.33693,-0.20224 1.39227,1.65147 0.32017,-0.35115 -0.77444,-2.03749 z" />
              <path id="hand-back-right" className={styles.staticBodyPart} d="m 64.301385,42.592325 1.51839,0.0828 0.78033,-0.65476 1.16673,2.18281 0.79187,3.34623 -0.49843,0.21064 -0.55144,-2.21453 -0.50541,0.24292 0.30356,2.5012 -0.62882,0.23021 -0.36124,-2.50014 -0.56203,0.16666 0.16765,2.77019 -0.77603,0.30634 -0.19719,-2.87245 -0.45732,-0.0278 -0.22215,2.64829 -0.66539,0.24928 0.0254,-4.56692 -0.3374,-0.20146 -1.38845,1.65469 -0.32098,-0.35041 0.76973,-2.03928 z" />

              {/* FEMORALES AISLADOS (Solo parte alta posterior de la pierna) */}
              <path id="leg-left" className={getMuscleClass('leg-left')} d="m 45.544695,49.403515 4.55099,-2.03879 0.63802,0.23079 0.0353,1.80672 0.075,4.64669 -1.97837,6.04282 0.47612,1.41403 -1.42812,3.29446 -1.76611,-0.30111 -0.50079,-2.11605 -0.1695,-1.75674 -2.42102,-8.15763 -0.34279,-3.64687 z" />
              <path id="leg-right" className={getMuscleClass('leg-right')} d="m 59.022925,49.035705 -3.97962,-1.70224 -0.56389,0.27131 -0.0528,1.79746 -0.075,4.64669 1.97837,6.04282 -0.47612,1.41403 1.42813,3.29446 1.7661,-0.30111 0.50079,-2.11605 0.1695,-1.75674 2.42102,-8.15763 0.009,-3.68308 z" />

              {/* GEMELOS POSTERIORES (Separados del Femoral) */}
              <path id="calf-back-left" className={getMuscleClass('calf-back-left')} d="m 51.176145,64.073985 -1.20605,3.01461 0.70738,0.26558 0.89754,3.51771 -0.55801,-4.01191 z m -5.08496,-3.15003 0.63355,1.8609 0.16813,2.03261 0.61314,1.93117 -0.90585,-0.0851 -0.28534,2.15982 z m 4.3014,6.58834 1.27664,4.99697 -0.28984,3.02284 -0.67869,10.06546 -1.66325,0.63506 -3.50399,-11.96959 1.24985,-7.17525 z" />
              <path id="calf-back-right" className={getMuscleClass('calf-back-right')} d="m 54.019305,64.073985 1.20605,3.01461 -0.70737,0.26558 -0.89755,3.51771 0.55802,-4.01191 z m 5.08496,-3.15003 -0.63355,1.8609 -0.16813,2.03261 -0.61313,1.93117 0.90584,-0.0851 0.28534,2.15982 z m -4.3014,6.58834 -1.27664,4.99697 0.28984,3.02284 0.67869,10.06546 1.66325,0.63506 3.504,-11.96959 -1.24986,-7.17525 z" />

              {/* PIES POSTERIORES (Visibles pero desactivados) */}
              <path id="feet-back-left" className={styles.staticBodyPart} d="m 50.933115,88.340995 0.85194,1.3581 0.37189,0.79238 -0.15588,1.21774 -0.76984,0.74446 -1.51185,0.12543 -1.1299,-0.29192 -0.24225,-0.95894 0.80765,-1.30405 -0.22562,-0.85987 0.29679,-0.84153 -0.0194,-1.81524 1.53568,-0.54817 z" />
              <path id="feet-back-right" className={styles.staticBodyPart} d="m 54.262335,88.340995 -0.85194,1.3581 -0.37189,0.79238 0.15589,1.21774 0.76983,0.74446 1.51186,0.12543 1.12989,-0.29192 -0.24225,-0.95894 -0.80765,-1.30405 0.22563,-0.85987 -0.29679,-0.84153 0.0194,-1.81524 -1.53568,-0.54817 z" />

              {/* GLÚTEOS, ESPALDA Y DORSALES */}
              <path id="buttock" className={getMuscleClass('buttock')} d="m 44.742845,39.689035 5.48374,1.86457 2.27386,1.3378 2.74195,-1.74412 4.51804,-1.28077 0.90009,2.29721 0.675,3.4346 -0.81272,5.02838 -2.82636,0.16819 -4.11256,-1.67581 -1.00814,0.39118 -0.95849,-0.39888 -4.44053,1.94411 -2.77023,-0.51478 -0.95181,-6.15325 0.36754,-2.7864 z" />
              <path id="loin" className={getMuscleClass('loin')} d="m 51.818445,37.309575 0.14418,2.97292 1.15984,-0.0241 0.048,-2.96488 2.80867,-0.81981 2.34029,-0.7541 1.34121,3.73319 -4.77886,1.36455 -2.33301,1.2158 -2.37536,-1.2333 -5.45663,-1.37716 1.51961,-3.95743 z" />
              <path id="column" className={getMuscleClass('column')} d="m 51.733705,14.788555 0.53876,25.33066 0.48967,-0.0297 0.65658,-25.3387 -0.28147,-0.84188 -1.25059,-4.9e-4 z" />
              <path id="back-right" className={getMuscleClass('back-right')} d="m 62.863315,16.685695 1.57473,1.56518 0.81404,2.06904 0.0384,2.52859 -1.48921,-1.23926 -2.76223,-1.15539 -1.84691,3.4342 -1.13679,5.49715 -0.0767,5.8593 -4.07066,1.10938 0.10355,-7.94098 1.94107,-4.90021 5.04395,-8.19335 z" />
              <path id="clavicule-right" className={getMuscleClass('clavicule-right')} d="m 55.439085,14.728535 -0.063,-2.62463 0.71441,1.15181 4.37994,1.49796 -4.97857,8.36746 -1.83043,5.08189 0.21949,-13.55362 z" />
              <path id="back-left" className={getMuscleClass('back-left')} d="m 42.200945,16.586495 -1.57473,1.56517 -0.81404,2.06905 -0.38603,2.52859 1.83679,-1.23927 2.76223,-1.15538 1.84691,3.4342 1.13679,5.49715 0.0767,5.8593 4.07066,1.10938 -0.10355,-7.94098 -1.94107,-4.90022 -5.04395,-8.19334 z" />
              <path id="clavicule-left" className={getMuscleClass('clavicule-left')} d="m 49.625175,14.629325 0.063,-2.62462 -0.71441,1.15181 -4.37994,1.49796 4.97857,8.36746 1.83043,5.08188 -0.21949,-13.55362 z" />

              {/* ZONA PÉLVICA ESTÁTICA */}
              <path id="genitalia" className={styles.staticBodyPart} d="m 14.404465,45.040075 0.0221,-0.0277 -0.14866,-0.37945 -3.10172,-3.40449 -0.23283,-0.0825 2.05918,5.32009 z m -1.17263,2.01833 1.27705,3.29948 0.42631,-4.04862 -0.25196,-0.64303 z m 4.05219,-2.01795 -0.0221,-0.0281 0.14867,-0.37926 3.10171,-3.40449 0.23246,-0.0825 -2.05843,5.3199 z m 1.17263,2.01795 -1.27706,3.29948 -0.42631,-4.04843 0.25197,-0.64303 z" />
            </svg>

            <div className={styles.hologramPedestal} />
          </div>
        </div>
      </main>

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      <Footer />
    </div>
  );
}