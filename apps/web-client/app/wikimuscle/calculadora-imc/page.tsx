'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { Scale, Ruler, Calculator, Gauge, BarChart3, Sparkles, RotateCcw } from 'lucide-react';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import tools from '../_components/WikiTools.module.css';
import HowToUse from '../_components/HowToUse';
import NumberStepper from '../_components/NumberStepper';
import CalcLoader, { minDelay } from '../_components/CalcLoader';
import ToolDecor from '../_components/ToolDecor';
import useCountUp from '../_components/useCountUp';
import IdealWeightChart from './IdealWeightChart';
import styles from './CalculadoraIMC.module.css';
import ImcSkeleton from './ImcSkeleton';
import { apiFetch } from '@/lib/api-fetch';

type ImcResult = { imc: number; message: string };

const CATEGORY: Record<string, { cls: string; tip: string }> = {
  'Bajo Peso': { cls: 'catUnder', tip: 'Prioriza un superávit calórico con proteína suficiente y entrenamiento de fuerza.' },
  'Peso Normal': { cls: 'catNormal', tip: '¡Vas muy bien! Mantén tu rutina y una alimentación equilibrada.' },
  'Sobrepeso': { cls: 'catOver', tip: 'Un déficit calórico moderado y cardio regular te acercarán a tu rango ideal.' },
  'Obesidad': { cls: 'catObese', tip: 'Te recomendamos combinar un plan guiado con asesoría profesional.' },
};

// Escala del medidor: 15 a 40 de IMC
const G_MIN = 15;
const G_MAX = 40;
const gaugePct = (v: number) => ((Math.min(G_MAX, Math.max(G_MIN, v)) - G_MIN) / (G_MAX - G_MIN)) * 100;
const SEGMENTS = [
  { from: G_MIN, to: 18.5, cls: 'segUnder', label: 'Bajo' },
  { from: 18.5, to: 25, cls: 'segNormal', label: 'Normal' },
  { from: 25, to: 30, cls: 'segOver', label: 'Sobrepeso' },
  { from: 30, to: G_MAX, cls: 'segObese', label: 'Obesidad' },
];

const LOADING_MESSAGES = ['Analizando tu peso…', 'Midiendo tu estatura…', 'Calculando tu IMC…'];

export default function CalculadoraIMCPage() {
  const router = useRouter();
  const [authLoading, setAuthLoading] = useState(true);

  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ImcResult | null>(null);
  const [needle, setNeedle] = useState(0);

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

  // La aguja parte desde la izquierda y se desliza hasta el valor
  useEffect(() => {
    if (!result) return;
    setNeedle(0);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setNeedle(gaugePct(result.imc))));
    return () => cancelAnimationFrame(id);
  }, [result]);

  const imcAnimated = useCountUp(result?.imc ?? null, 1200, 1);

  const handleLogout = async () => {
    try {
      await auth.signOut();
      router.push('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
      showToast('Error al cerrar sesión', 'error');
    }
  };

  const numHeight = parseFloat(height);
  const numWeight = parseFloat(weight);

  const handleCalculate = async () => {
    if (!height || !weight || numHeight < 100 || numHeight > 250 || numWeight < 25 || numWeight > 300) {
      showToast('Ingresa un peso válido (25 a 300 kg) y una altura válida (100 a 250 cm).', 'error');
      return;
    }

    setIsLoading(true);
    setResult(null);

    try {
      const [response] = await Promise.all([
        apiFetch(`${API_BASE_URL}/health-tools/imc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ height: numHeight, weight: numWeight }),
        }),
        minDelay(1300),
      ]);
      const data = await response.json();

      if (!response.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message || 'Error al calcular.';
        showToast(msg, 'error');
        return;
      }
      setResult(data);
      showToast('Cálculo realizado con éxito', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo conectar con el servidor.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const reset = () => {
    setResult(null);
    setHeight('');
    setWeight('');
  };

  if (authLoading) return <ImcSkeleton />;

  const cat = result ? CATEGORY[result.message] : null;
  const hM = numHeight / 100;
  const healthyMin = result ? Math.round(18.5 * hM * hM) : 0;
  const healthyMax = result ? Math.round(24.9 * hM * hM) : 0;

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={handleLogout} />
      <main className={`${styles.mainContent} fg-page-enter`}>
        <ToolDecor icons={[<Scale key="a" size={64} />, <Ruler key="b" size={56} />, <Gauge key="c" size={60} />, <Calculator key="d" size={52} />]} />

        <div className={styles.contentWrapper}>
          {/* COLUMNA IZQUIERDA: CALCULADORA */}
          <section className={`${tools.toolCard} ${styles.calculatorContainer}`}>
            <header className={tools.toolHeader}>
              <span className={tools.toolHeaderIcon}><Gauge size={28} /></span>
              <div>
                <span className={tools.toolEyebrow}>WikiMuscle · Herramienta</span>
                <h1 className={tools.toolTitle}>Calculadora de IMC</h1>
                <p className={tools.toolSubtitle}>Descubre en segundos si tu peso está en un rango saludable para tu estatura.</p>
              </div>
            </header>

            <HowToUse
              intro={<>El <strong>Índice de Masa Corporal (IMC)</strong> relaciona tu peso con tu estatura para estimar si estás en un rango saludable. Úsalo como punto de partida para elegir tu plan de entrenamiento o guía nutricional en <strong>FrameGym</strong>.</>}
              steps={[
                { icon: <Scale size={18} />, title: 'Ingresa tus datos', text: 'Escribe tu peso en kg y tu estatura en cm, o usa las flechas.' },
                { icon: <Calculator size={18} />, title: 'Calcula', text: 'Presiona Calcular para conocer tu IMC y tu categoría.' },
                { icon: <BarChart3 size={18} />, title: 'Compara', text: 'Revisa el gráfico lateral para ver tu peso ideal.' },
              ]}
            />

            <div className={tools.sectionLabel}><span className={tools.sectionLabelNum}>1</span> Tus medidas</div>

            <div className={styles.inputGroup}>
              <NumberStepper
                id="weight" label="Peso" unit="kg" required
                icon={<Scale size={15} />}
                value={weight} onChange={setWeight}
                min={25} max={300} step={0.5} decimals={1} start={70}
                placeholder="Ej: 70"
              />
              <NumberStepper
                id="height" label="Altura" unit="cm" required
                icon={<Ruler size={15} />}
                value={height} onChange={setHeight}
                min={100} max={250} step={1} decimals={0} start={170}
                placeholder="Ej: 175"
              />
            </div>

            <button onClick={handleCalculate} className={tools.calcButton} disabled={isLoading}>
              <Calculator size={20} /> {isLoading ? 'Calculando…' : 'Calcular mi IMC'}
            </button>

            {/* RESULTADO */}
            {isLoading && <CalcLoader messages={LOADING_MESSAGES} />}

            {result && cat && (
              <div className={`${styles.resultBox} ${styles[cat.cls]}`}>
                <div className={styles.resultTop}>
                  <div>
                    <span className={styles.resultLabel}>Tu IMC</span>
                    <span className={styles.resultValue}>{imcAnimated.toFixed(1)}</span>
                  </div>
                  <span className={styles.resultChip}><Sparkles size={14} /> {result.message}</span>
                </div>

                <div className={styles.gauge}>
                  <div className={styles.gaugeTrack}>
                    {SEGMENTS.map((s) => (
                      <span
                        key={s.cls}
                        className={`${styles.gaugeSeg} ${styles[s.cls]}`}
                        style={{ width: `${gaugePct(s.to) - gaugePct(s.from)}%` }}
                      />
                    ))}
                    <span className={styles.gaugeNeedle} style={{ left: `${needle}%` }}>
                      <span className={styles.gaugeNeedleDot} />
                    </span>
                  </div>
                  <div className={styles.gaugeLabels}>
                    {SEGMENTS.map((s) => (
                      <span key={s.cls} style={{ width: `${gaugePct(s.to) - gaugePct(s.from)}%` }}>{s.label}</span>
                    ))}
                  </div>
                </div>

                <div className={styles.resultFacts}>
                  <div>
                    <span>Rango saludable para {numHeight} cm</span>
                    <strong>{healthyMin}–{healthyMax} kg</strong>
                  </div>
                  <div>
                    <span>Tu peso actual</span>
                    <strong>{numWeight} kg</strong>
                  </div>
                </div>

                <p className={styles.resultTip}>{cat.tip}</p>

                <button type="button" className={styles.resetBtn} onClick={reset}>
                  <RotateCcw size={14} /> Nuevo cálculo
                </button>
              </div>
            )}
          </section>

          {/* COLUMNA DERECHA: GRÁFICO INTERACTIVO */}
          <IdealWeightChart
            userHeight={Number.isFinite(numHeight) ? numHeight : undefined}
            userWeight={Number.isFinite(numWeight) && numWeight >= 25 ? numWeight : undefined}
          />
        </div>
      </main>

      {toast.show && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast({ ...toast, show: false })} />
      )}

      <Footer />
    </div>
  );
}
