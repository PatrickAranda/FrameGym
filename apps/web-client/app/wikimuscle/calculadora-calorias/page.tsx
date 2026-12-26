'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useState, useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Flame, Scale, Ruler, Cake, User, UserRound, Armchair, Footprints, Bike, Dumbbell, Trophy,
  TrendingDown, Minus, TrendingUp, Target, Calculator, Activity, Utensils, Droplet, Apple, Beef, Wheat,
  Sparkles, RotateCcw,
} from 'lucide-react';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import tools from '../_components/WikiTools.module.css';
import HowToUse from '../_components/HowToUse';
import NumberStepper from '../_components/NumberStepper';
import CalcLoader, { minDelay } from '../_components/CalcLoader';
import ToolDecor from '../_components/ToolDecor';
import useCountUp from '../_components/useCountUp';
import styles from './Calorias.module.css';
import CaloriasSkeleton from './CaloriasSkeleton';
import { apiFetch } from '@/lib/api-fetch';

const ACTIVITY: { value: string; label: string; desc: string; icon: ReactNode }[] = [
  { value: '1.2', label: 'Sedentario', desc: 'Poco o nada', icon: <Armchair size={20} /> },
  { value: '1.375', label: 'Ligero', desc: '1-3 días/sem', icon: <Footprints size={20} /> },
  { value: '1.55', label: 'Moderado', desc: '3-5 días/sem', icon: <Bike size={20} /> },
  { value: '1.725', label: 'Fuerte', desc: '6-7 días/sem', icon: <Dumbbell size={20} /> },
  { value: '1.9', label: 'Muy fuerte', desc: 'Doble sesión', icon: <Trophy size={20} /> },
];

const GOALS: { value: string; label: string; delta: string; icon: ReactNode; tone: string }[] = [
  { value: 'lose_fast', label: 'Perder rápido', delta: '-500 kcal', icon: <TrendingDown size={16} />, tone: 'toneLose' },
  { value: 'lose_slow', label: 'Perder lento', delta: '-250 kcal', icon: <TrendingDown size={16} />, tone: 'toneLose' },
  { value: 'maintain', label: 'Mantener', delta: '± 0 kcal', icon: <Minus size={16} />, tone: 'toneKeep' },
  { value: 'gain_slow', label: 'Ganar lento', delta: '+250 kcal', icon: <TrendingUp size={16} />, tone: 'toneGain' },
  { value: 'gain_fast', label: 'Ganar rápido', delta: '+500 kcal', icon: <TrendingUp size={16} />, tone: 'toneGain' },
];

// Reparto sugerido de macros: 30% proteína · 40% carbohidratos · 30% grasas
const MACROS = [
  { key: 'p', label: 'Proteína', pct: 0.3, kcalPerG: 4, color: '#fbbf24', icon: <Beef size={15} /> },
  { key: 'c', label: 'Carbohidratos', pct: 0.4, kcalPerG: 4, color: '#3b82f6', icon: <Wheat size={15} /> },
  { key: 'f', label: 'Grasas', pct: 0.3, kcalPerG: 9, color: '#22c55e', icon: <Droplet size={15} /> },
];

const LOADING_MESSAGES = ['Calculando tu metabolismo basal…', 'Sumando tu actividad…', 'Ajustando a tu objetivo…'];

export default function CalculadoraCaloriasPage() {
  const router = useRouter();
  const [authLoading, setAuthLoading] = useState(true);

  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [activityLevel, setActivityLevel] = useState('1.2');
  const [goal, setGoal] = useState('maintain');

  const [isLoading, setIsLoading] = useState(false);
  const [calories, setCalories] = useState<number | null>(null);
  const [resultWeight, setResultWeight] = useState(0);
  const [ringOn, setRingOn] = useState(false);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false, message: '', type: 'success'
  });
  const showToast = (message: string, type: 'success' | 'error') => setToast({ show: true, message, type });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) router.push('/login');
      else setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [router]);

  // Activa el dibujo del anillo de macros un frame después de mostrar el resultado
  useEffect(() => {
    if (calories === null) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setRingOn(true)));
    return () => cancelAnimationFrame(id);
  }, [calories]);

  const kcalAnimated = useCountUp(calories, 1300);

  const handleLogout = async () => {
    try {
      await auth.signOut();
      router.push('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
      showToast('Error al cerrar sesión', 'error');
    }
  };

  const handleCalculate = async () => {
    const numAge = parseInt(age, 10);
    const numWeight = parseFloat(weight);
    const numHeight = parseFloat(height);

    if (!age || !weight || !height || numAge < 10 || numAge > 120 || numWeight < 25 || numWeight > 300 || numHeight < 100 || numHeight > 250) {
      showToast('Por favor ingresa valores válidos (Edad: 10-120, Peso: 25-300 kg, Altura: 100-250 cm).', 'error');
      return;
    }

    setIsLoading(true);
    setCalories(null);
    setRingOn(false);

    try {
      const [response] = await Promise.all([
        apiFetch(`${API_BASE_URL}/health-tools/calories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gender, age: numAge, weight: numWeight, height: numHeight, activityLevel, goal }),
        }),
        minDelay(1400),
      ]);
      const data = await response.json();

      if (!response.ok) {
        const errorMessage = Array.isArray(data.message)
          ? data.message.join(', ')
          : (data.message || 'Error al calcular las calorías.');
        showToast(errorMessage, 'error');
        return;
      }

      setResultWeight(numWeight);
      setCalories(data.calories);
      showToast('Cálculo realizado con éxito.', 'success');
    } catch {
      showToast('No se pudo conectar con el servidor. Inténtalo de nuevo.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const reset = () => {
    setCalories(null);
    setRingOn(false);
  };

  if (authLoading) return <CaloriasSkeleton />;

  const goalInfo = GOALS.find((g) => g.value === goal)!;
  const activityInfo = ACTIVITY.find((a) => a.value === activityLevel)!;

  // Anillo de macros (SVG)
  const R = 54;
  const C = 2 * Math.PI * R;
  let offsetAcc = 0;

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />
      <main className={`${styles.mainContent} fg-page-enter`}>
        <ToolDecor icons={[<Flame key="a" size={64} />, <Apple key="b" size={54} />, <Dumbbell key="c" size={60} />, <Utensils key="d" size={52} />, <Activity key="e" size={50} />, <Droplet key="f" size={46} />]} />

        <div className={styles.layout}>
          {/* FORMULARIO */}
          <section className={`${tools.toolCard} ${styles.calculatorContainer}`}>
            <header className={tools.toolHeader}>
              <span className={tools.toolHeaderIcon}><Flame size={28} /></span>
              <div>
                <span className={tools.toolEyebrow}>WikiMuscle · Herramienta</span>
                <h1 className={tools.toolTitle}>Calculadora de Calorías</h1>
                <p className={tools.toolSubtitle}>Estima cuántas calorías necesitas al día según tu cuerpo, tu actividad y tu objetivo.</p>
              </div>
            </header>

            <HowToUse
              intro={<>Calcula tu <strong>gasto energético diario (TDEE)</strong> a partir de tu metabolismo basal y tu nivel de actividad, y lo ajusta a tu meta para que sepas cuánto comer en <strong>FrameGym</strong>.</>}
              steps={[
                { icon: <User size={18} />, title: 'Tus datos', text: 'Indica género, edad, peso y altura.' },
                { icon: <Activity size={18} />, title: 'Actividad y meta', text: 'Elige cuánto entrenas y qué quieres lograr.' },
                { icon: <Calculator size={18} />, title: 'Resultado', text: 'Obtén tus calorías diarias y un reparto de macros.' },
              ]}
            />

            <div className={tools.sectionLabel}><span className={tools.sectionLabelNum}>1</span> Datos personales</div>

            <div className={tools.segmented} role="group" aria-label="Género">
              <span className={`${tools.segmentedPill} ${gender === 'female' ? tools.segmentedPillRight : ''}`} />
              <button type="button" aria-pressed={gender === 'male'} onClick={() => setGender('male')}>
                <User size={15} /> Masculino
              </button>
              <button type="button" aria-pressed={gender === 'female'} onClick={() => setGender('female')}>
                <UserRound size={15} /> Femenino
              </button>
            </div>

            <div className={styles.inputGrid}>
              <NumberStepper id="age" label="Edad" unit="años" required icon={<Cake size={15} />}
                value={age} onChange={setAge} min={10} max={120} step={1} start={25} placeholder="Ej: 25" />
              <NumberStepper id="weight" label="Peso" unit="kg" required icon={<Scale size={15} />}
                value={weight} onChange={setWeight} min={25} max={300} step={0.5} decimals={1} start={70} placeholder="Ej: 70" />
              <NumberStepper id="height" label="Altura" unit="cm" required icon={<Ruler size={15} />}
                value={height} onChange={setHeight} min={100} max={250} step={1} start={170} placeholder="Ej: 175" />
            </div>

            <div className={tools.sectionLabel}><span className={tools.sectionLabelNum}>2</span> Nivel de actividad física</div>

            <div className={styles.activityGrid} role="radiogroup" aria-label="Nivel de actividad física">
              {ACTIVITY.map((a, i) => (
                <button
                  key={a.value}
                  type="button"
                  role="radio"
                  aria-checked={activityLevel === a.value}
                  className={`${styles.activityCard} ${activityLevel === a.value ? styles.optionActive : ''}`}
                  onClick={() => setActivityLevel(a.value)}
                >
                  <span className={styles.activityIcon}>{a.icon}</span>
                  <strong>{a.label}</strong>
                  <span>{a.desc}</span>
                  <span className={styles.activityLevelBars} aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((b) => <i key={b} className={b <= i ? styles.barOn : ''} />)}
                  </span>
                </button>
              ))}
            </div>

            <div className={tools.sectionLabel}><span className={tools.sectionLabelNum}>3</span> Tu objetivo</div>

            <div className={styles.goalGrid} role="radiogroup" aria-label="Tu objetivo">
              {GOALS.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  role="radio"
                  aria-checked={goal === g.value}
                  className={`${styles.goalChip} ${styles[g.tone]} ${goal === g.value ? styles.optionActive : ''}`}
                  onClick={() => setGoal(g.value)}
                >
                  <span className={styles.goalIcon}>{g.icon}</span>
                  <span className={styles.goalText}>
                    <strong>{g.label}</strong>
                    <span>{g.delta}</span>
                  </span>
                </button>
              ))}
            </div>

            <button onClick={handleCalculate} className={tools.calcButton} disabled={isLoading}>
              <Flame size={20} /> {isLoading ? 'Calculando…' : 'Calcular mis calorías'}
            </button>
          </section>

          {/* PANEL DE RESULTADO */}
          <aside className={`${tools.toolCard} ${styles.resultPanel}`} style={{ animationDelay: '120ms' }} aria-live="polite">
            {isLoading ? (
              <div className={styles.panelCenter}><CalcLoader messages={LOADING_MESSAGES} /></div>
            ) : calories === null ? (
              <div className={styles.emptyResult}>
                <div className={styles.flameOrb}>
                  <span className={styles.flameHalo} />
                  <Flame size={46} />
                </div>
                <h2>Tu plan diario aparecerá aquí</h2>
                <p>Completa el formulario y presiona <strong>Calcular</strong> para ver tus calorías y macros sugeridos.</p>
                <ul className={styles.factList}>
                  <li><Target size={16} /> Objetivo: <strong>{goalInfo.label}</strong></li>
                  <li><Activity size={16} /> Actividad: <strong>{activityInfo.label}</strong></li>
                  <li><Sparkles size={16} /> Fórmula Mifflin-St Jeor</li>
                </ul>
              </div>
            ) : (
              <div className={styles.resultContent}>
                <span className={styles.resultEyebrow}><Flame size={14} /> Calorías diarias recomendadas</span>
                <div className={styles.resultValueRow}>
                  <span className={styles.resultValue}>{Math.round(kcalAnimated).toLocaleString('es-CL')}</span>
                  <span className={styles.resultUnit}>kcal</span>
                </div>
                <span className={`${styles.resultGoal} ${styles[goalInfo.tone]}`}>
                  {goalInfo.icon} {goalInfo.label} · {goalInfo.delta}
                </span>

                <div className={styles.macroBlock}>
                  <svg viewBox="0 0 140 140" className={styles.ring} aria-hidden="true">
                    <circle cx="70" cy="70" r={R} className={styles.ringBg} />
                    {MACROS.map((m) => {
                      const len = C * m.pct;
                      const el = (
                        <circle
                          key={m.key}
                          cx="70" cy="70" r={R}
                          stroke={m.color}
                          className={styles.ringSeg}
                          strokeDasharray={`${ringOn ? len - 3 : 0} ${C}`}
                          strokeDashoffset={-offsetAcc}
                        />
                      );
                      offsetAcc += len;
                      return el;
                    })}
                    <text x="70" y="66" className={styles.ringBig}>3</text>
                    <text x="70" y="86" className={styles.ringSmall}>MACROS</text>
                  </svg>

                  <ul className={styles.macroList}>
                    {MACROS.map((m, i) => (
                      <li key={m.key} style={{ animationDelay: `${300 + i * 120}ms` }}>
                        <span className={styles.macroDot} style={{ background: m.color }}>{m.icon}</span>
                        <span className={styles.macroName}>{m.label}<em>{Math.round(m.pct * 100)}%</em></span>
                        <strong>{Math.round((calories * m.pct) / m.kcalPerG)} g</strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={styles.extraGrid}>
                  <div>
                    <Utensils size={16} />
                    <span>Por comida (4 al día)</span>
                    <strong>{Math.round(calories / 4)} kcal</strong>
                  </div>
                  <div>
                    <Droplet size={16} />
                    <span>Agua sugerida</span>
                    <strong>{((resultWeight * 35) / 1000).toFixed(1)} L</strong>
                  </div>
                </div>

                <p className={styles.resultNote}>Reparto orientativo. Ajusta según tu progreso o la guía de un profesional.</p>

                <button type="button" className={styles.resetBtn} onClick={reset}>
                  <RotateCcw size={14} /> Nuevo cálculo
                </button>
              </div>
            )}
          </aside>
        </div>
      </main>

      {toast.show && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast({ ...toast, show: false })} />
      )}

      <Footer />
    </div>
  );
}
