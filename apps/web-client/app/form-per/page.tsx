"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { getDocsCached } from "@/lib/firestoreCache";
import ThemeToggle from "../components/theme/ThemeToggle";
import Toast from "@/app/components/toast/Toast";
import AuthAgentsPanel, {
  type AgentLines,
  type AgentsMood,
} from "@/app/components/auth/AuthAgentsPanel";
import styles from "./form-per.module.css";
import {
  FiMapPin,
  FiTarget,
  FiActivity,
  FiCalendar,
  FiUserCheck,
  FiCheck,
  FiArrowRight,
  FiArrowLeft,
  FiEdit2,
  FiTrendingDown,
  FiTrendingUp,
  FiRepeat,
  FiUsers,
  FiUser,
  FiZap,
} from "react-icons/fi";

interface Sucursal {
  id: string;
  Nombre: string;
  Dirección: string;
  [key: string]: unknown;
}

/** Los valores se guardan igual que antes (admin/usuarios los lee tal cual). */
const OBJETIVOS = [
  {
    value: "baja porcentaje de grasa",
    label: "Bajar porcentaje de grasa",
    hint: "Quemar grasa y definir",
    icon: FiTrendingDown,
  },
  {
    value: "aumentar masa muscular",
    label: "Aumentar masa muscular",
    hint: "Ganar fuerza y volumen",
    icon: FiTrendingUp,
  },
  {
    value: "recompocision fisica",
    label: "Recomposición física",
    hint: "Perder grasa y ganar músculo",
    icon: FiRepeat,
  },
] as const;

type StepId = "sede" | "objetivo" | "medidas" | "nacimiento" | "coach" | "resumen";

const STEPS: Array<{ id: StepId; label: string; icon: typeof FiMapPin }> = [
  { id: "sede", label: "Sede", icon: FiMapPin },
  { id: "objetivo", label: "Objetivo", icon: FiTarget },
  { id: "medidas", label: "Medidas", icon: FiActivity },
  { id: "nacimiento", label: "Nacimiento", icon: FiCalendar },
  { id: "coach", label: "Coach", icon: FiUserCheck },
  { id: "resumen", label: "Resumen", icon: FiCheck },
];

const QUESTION_COUNT = STEPS.length - 1; // el resumen no es una pregunta

const BUILD_TASKS = [
  "Asociando tu sede",
  "Ajustando rutinas a tu objetivo",
  "Calculando tus rangos de entrenamiento",
  "Preparando a Atlas y Atenea",
];

function ageFrom(dateStr: string): number | null {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age;
}

function formatDate(dateStr: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  return `${d}-${m}-${y}`;
}

export default function FormularioPersonalizacionPage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion() ?? false;

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedSucursal, setSelectedSucursal] = useState("");
  const [objetivo, setObjetivo] = useState("");
  const [estatura, setEstatura] = useState("");
  const [peso, setPeso] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [necesitaCoach, setNecesitaCoach] = useState<boolean | null>(null);

  const [phase, setPhase] = useState<"form" | "building" | "done">("form");
  const [buildIndex, setBuildIndex] = useState(0);
  const [fieldError, setFieldError] = useState("");

  const [toast, setToast] = useState<{ show: boolean; message: string; type: "success" | "error" }>({
    show: false,
    message: "",
    type: "success",
  });
  const showToast = (message: string, type: "success" | "error") => setToast({ show: true, message, type });

  const advanceTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
  }, []);

  // Sesión + si ya completó el formulario + sedes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.push("/login");
        return;
      }
      try {
        const userDoc = await getDoc(doc(db, "users", currentUser.uid));
        if (userDoc.exists() && userDoc.data()["form-per"] === 1) {
          router.push("/dashboard");
          return;
        }
        setUser(currentUser);
        const snap = await getDocsCached("sucursales");
        setSucursales(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Sucursal));
      } catch (err) {
        console.error("Error al cargar el formulario:", err);
        showToast("No pudimos cargar las sedes. Recarga la página.", "error");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [router]);

  const firstName = (user?.displayName || "").trim().split(/\s+/)[0] || "";
  const sede = sucursales.find((s) => s.id === selectedSucursal);
  const objetivoInfo = OBJETIVOS.find((o) => o.value === objetivo);
  const age = ageFrom(fechaNacimiento);

  // ---------------------------------------------------------------- validación
  const validate = (id: StepId): string => {
    switch (id) {
      case "sede":
        return selectedSucursal ? "" : "Elige una sede para continuar.";
      case "objetivo":
        return objetivo ? "" : "Elige tu objetivo principal.";
      case "medidas": {
        const e = Number(estatura);
        const p = Number(peso);
        if (!estatura || e < 120 || e > 230) return "Ingresa una estatura entre 120 y 230 cm.";
        if (!peso || p < 30 || p > 250) return "Ingresa un peso entre 30 y 250 kg.";
        return "";
      }
      case "nacimiento":
        if (age === null) return "Ingresa tu fecha de nacimiento.";
        if (age < 14) return "Debes tener al menos 14 años para entrenar en FrameGym.";
        if (age > 100) return "Revisa el año de tu fecha de nacimiento.";
        return "";
      case "coach":
        return necesitaCoach === null ? "Elige una opción." : "";
      default:
        return "";
    }
  };

  const goTo = (next: number) => {
    setFieldError("");
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  // Si el usuario vuelve a editar una respuesta desde el resumen, al terminar
  // esa pregunta regresa directo al resumen (si el resto sigue completo).
  const editingRef = useRef(false);
  const edit = (i: number) => {
    editingRef.current = true;
    goTo(i);
  };
  const nextIndex = (from: number) => {
    const last = STEPS.length - 1;
    if (editingRef.current) {
      const allOk = STEPS.slice(0, QUESTION_COUNT).every((s, i) => i === from || !validate(s.id));
      if (allOk) {
        editingRef.current = false;
        return last;
      }
    }
    return Math.min(from + 1, last);
  };

  const next = () => {
    const err = validate(STEPS[step].id);
    if (err) {
      setFieldError(err);
      return;
    }
    goTo(nextIndex(step));
  };

  /** Para preguntas de un clic: marca la opción y avanza con una pequeña pausa. */
  const pickAndAdvance = (apply: () => void) => {
    apply();
    setFieldError("");
    const target = nextIndex(step);
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(
      () => {
        setDirection(1);
        setStep(target);
      },
      reduceMotion ? 0 : 420,
    );
  };

  // ------------------------------------------------------------------ guardado
  const handleSubmit = async () => {
    if (!user) return;
    for (let i = 0; i < QUESTION_COUNT; i += 1) {
      const err = validate(STEPS[i].id);
      if (err) {
        goTo(i);
        setFieldError(err);
        return;
      }
    }

    setPhase("building");
    setBuildIndex(0);
    const started = Date.now();

    try {
      await setDoc(
        doc(db, "users", user.uid),
        {
          personalizacion: {
            sucursal: selectedSucursal,
            objetivo,
            medidas: { estatura: Number(estatura), peso: Number(peso) },
            fechaNacimiento,
            necesitaCoach,
          },
          "form-per": 1,
        },
        { merge: true },
      );
      // La animación dura al menos lo justo para leerla.
      const minMs = reduceMotion ? 600 : BUILD_TASKS.length * 700 + 300;
      await new Promise((r) => setTimeout(r, Math.max(0, minMs - (Date.now() - started))));
      setPhase("done");
      setTimeout(() => router.push("/dashboard"), reduceMotion ? 800 : 2200);
    } catch (err) {
      console.error(err);
      setPhase("form");
      showToast("Hubo un error al guardar tus datos. Inténtalo de nuevo.", "error");
    }
  };

  // Avanza la lista de tareas mientras se construye el ambiente
  useEffect(() => {
    if (phase !== "building") return;
    if (buildIndex >= BUILD_TASKS.length) return;
    const t = window.setTimeout(() => setBuildIndex((i) => i + 1), reduceMotion ? 100 : 700);
    return () => window.clearTimeout(t);
  }, [phase, buildIndex, reduceMotion]);

  // ---------------------------------------------------------------- progreso
  const answered = [
    !!selectedSucursal,
    !!objetivo,
    !validate("medidas"),
    !validate("nacimiento"),
    necesitaCoach !== null,
  ].filter(Boolean).length;
  const progress =
    phase === "done" ? 100 : phase === "building" ? 92 : Math.round((answered / QUESTION_COUNT) * 85);

  const progressMessage =
    phase === "done"
      ? "¡Tu ambiente personalizado está listo!"
      : phase === "building"
        ? "Creando tu ambiente personalizado..."
        : progress >= 68
          ? "Tu ambiente personalizado está casi listo"
          : progress >= 34
            ? "Tu ambiente personalizado va tomando forma"
            : "Comencemos a crear tu ambiente personalizado";

  // ------------------------------------------------------------ Atlas y Atenea
  const agentLines: AgentLines = useMemo(() => {
    if (phase === "done")
      return {
        atlas: `¡Listo${firstName ? `, ${firstName}` : ""}! Tu ambiente personalizado ya está armado.`,
        atenea: "Te llevamos a tu panel. ¡A darlo todo desde hoy!",
      };
    if (phase === "building")
      return {
        atlas: "Estoy ajustando tus rutinas a tu objetivo...",
        atenea: "Y yo dejo todo listo para tu primer día. ¡Ya casi!",
      };
    switch (STEPS[step].id) {
      case "sede":
        return {
          atlas: `¡Hola${firstName ? ` ${firstName}` : ""}! Empecemos: ¿en qué sede vas a entrenar?`,
          atenea: "Elige la que te quede más cerca. Puedes cambiarla después en Mi Cuenta.",
        };
      case "objetivo":
        return {
          atlas: sede ? `${sede.Nombre}, buena elección. ¿Cuál es tu objetivo principal?` : "¿Cuál es tu objetivo principal?",
          atenea: "Con esto ajustamos tus rutinas, tus recetas y cómo medimos tu progreso.",
        };
      case "medidas":
        return {
          atlas: "Ahora tus medidas: estatura y peso. Son tu punto de partida.",
          atenea: "Son privadas: solo las usamos para mostrarte cuánto avanzas.",
        };
      case "nacimiento":
        return {
          atlas: "¿Cuándo naciste? Así calculo tus rangos de entrenamiento.",
          atenea: "Prometemos saludarte en tu cumpleaños.",
        };
      case "coach":
        return {
          atlas: "Última pregunta: ¿quieres que un coach real te acompañe?",
          atenea: "Si dices que sí, un coach de tu sede te contactará para tu primera sesión.",
        };
      default:
        return {
          atlas: "¡Eso es todo! Revisa tus respuestas.",
          atenea: "Tu ambiente personalizado está casi listo. Solo falta un clic.",
        };
    }
  }, [phase, step, firstName, sede]);

  const agentMood: AgentsMood =
    phase === "done" ? "happy" : phase === "building" ? "working" : fieldError ? "error" : "listening";

  // ------------------------------------------------------------------- render
  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.loaderRing} aria-hidden />
        <p>Preparando tu formulario...</p>
      </div>
    );
  }

  const stepId = STEPS[step].id;

  const progressFooter = (
    <div className={styles.panelProgress}>
      <div className={styles.panelProgressTop}>
        <span>{progressMessage}</span>
        <strong>{progress}%</strong>
      </div>
      <div className={styles.progressTrack}>
        <motion.div
          className={styles.progressFill}
          initial={false}
          animate={{ width: `${progress}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>
    </div>
  );

  const variants = {
    enter: (dir: number) => ({ opacity: 0, x: reduceMotion ? 0 : dir * 60, filter: "blur(4px)" }),
    center: { opacity: 1, x: 0, filter: "blur(0px)" },
    exit: (dir: number) => ({ opacity: 0, x: reduceMotion ? 0 : dir * -60, filter: "blur(4px)" }),
  };

  return (
    <div className={styles.container}>
      <AuthAgentsPanel
        compact
        kicker="Personaliza tu experiencia"
        headline={
          <>
            Tu ambiente <br />
            <em>a tu medida.</em>
          </>
        }
        description="Responde unas preguntas rápidas y Atlas y Atenea preparan todo para tu primer día."
        lines={agentLines}
        mood={agentMood}
        footer={progressFooter}
      />

      <main className={styles.formPanel}>
        <header className={styles.topBar}>
          <span className={styles.topStatus}>
            <FiZap size={14} /> {progressMessage}
          </span>
          <ThemeToggle />
        </header>

        {phase === "form" ? (
          <div className={styles.flow}>
            {/* Indicador de pasos */}
            <ol className={styles.stepper} aria-label="Progreso del formulario">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                const state = i < step ? "done" : i === step ? "current" : "todo";
                const canJump = i < step;
                return (
                  <li key={s.id} className={styles.stepItem} data-state={state}>
                    <button
                      type="button"
                      className={styles.stepDot}
                      onClick={() => canJump && goTo(i)}
                      disabled={!canJump}
                      aria-current={state === "current" ? "step" : undefined}
                      aria-label={`Paso ${i + 1}: ${s.label}`}
                    >
                      {state === "done" ? <FiCheck size={14} /> : <Icon size={14} />}
                    </button>
                    <span className={styles.stepLabel}>{s.label}</span>
                  </li>
                );
              })}
            </ol>

            {/* Respuestas anteriores como "chips" del flujo */}
            <div className={styles.answers} aria-live="polite">
              <AnimatePresence initial={false}>
                {step > 0 && sede && (
                  <AnswerChip key="sede" icon={<FiMapPin />} label={sede.Nombre} onEdit={() => edit(0)} />
                )}
                {step > 1 && objetivoInfo && (
                  <AnswerChip key="obj" icon={<FiTarget />} label={objetivoInfo.label} onEdit={() => edit(1)} />
                )}
                {step > 2 && estatura && peso && (
                  <AnswerChip key="med" icon={<FiActivity />} label={`${estatura} cm · ${peso} kg`} onEdit={() => edit(2)} />
                )}
                {step > 3 && fechaNacimiento && (
                  <AnswerChip key="nac" icon={<FiCalendar />} label={`${age} años`} onEdit={() => edit(3)} />
                )}
              </AnimatePresence>
            </div>

            <div className={styles.questionArea}>
              <AnimatePresence mode="wait" custom={direction}>
                <motion.section
                  key={stepId}
                  className={styles.question}
                  custom={direction}
                  variants={variants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className={styles.questionKicker}>
                    {stepId === "resumen" ? "Último paso" : `Pregunta ${step + 1} de ${QUESTION_COUNT}`}
                  </span>

                  {stepId === "sede" && (
                    <>
                      <h2 className={styles.questionTitle}>Elige tu sede</h2>
                      <p className={styles.questionHint}>La sucursal donde vas a entrenar más seguido.</p>
                      <div className={styles.optionGrid}>
                        {sucursales.length === 0 && (
                          <p className={styles.emptyNote}>No hay sedes disponibles por ahora.</p>
                        )}
                        {sucursales.map((s, i) => (
                          <OptionCard
                            key={s.id}
                            index={i}
                            selected={selectedSucursal === s.id}
                            icon={<FiMapPin />}
                            title={s.Nombre}
                            subtitle={s.Dirección}
                            onClick={() => pickAndAdvance(() => setSelectedSucursal(s.id))}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {stepId === "objetivo" && (
                    <>
                      <h2 className={styles.questionTitle}>¿Cuál es tu objetivo?</h2>
                      <p className={styles.questionHint}>Puedes cambiarlo cuando quieras.</p>
                      <div className={styles.optionGrid}>
                        {OBJETIVOS.map((o, i) => {
                          const Icon = o.icon;
                          return (
                            <OptionCard
                              key={o.value}
                              index={i}
                              selected={objetivo === o.value}
                              icon={<Icon />}
                              title={o.label}
                              subtitle={o.hint}
                              onClick={() => pickAndAdvance(() => setObjetivo(o.value))}
                            />
                          );
                        })}
                      </div>
                    </>
                  )}

                  {stepId === "medidas" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        next();
                      }}
                    >
                      <h2 className={styles.questionTitle}>Tus medidas</h2>
                      <p className={styles.questionHint}>Tu punto de partida para medir el progreso.</p>
                      <div className={styles.inputRow}>
                        <NumberField
                          id="estatura"
                          label="Estatura"
                          unit="cm"
                          placeholder="175"
                          value={estatura}
                          onChange={setEstatura}
                          autoFocus
                        />
                        <NumberField id="peso" label="Peso" unit="kg" placeholder="70" value={peso} onChange={setPeso} />
                      </div>
                      <button type="submit" hidden />
                    </form>
                  )}

                  {stepId === "nacimiento" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        next();
                      }}
                    >
                      <h2 className={styles.questionTitle}>¿Cuándo naciste?</h2>
                      <p className={styles.questionHint}>Lo usamos para ajustar tu intensidad de entrenamiento.</p>
                      <label className={styles.field} htmlFor="fechaNacimiento">
                        <span className={styles.fieldIcon}>
                          <FiCalendar />
                        </span>
                        <input
                          id="fechaNacimiento"
                          type="date"
                          value={fechaNacimiento}
                          max={new Date().toISOString().slice(0, 10)}
                          onChange={(e) => {
                            setFechaNacimiento(e.target.value);
                            setFieldError("");
                          }}
                          autoFocus
                        />
                        {age !== null && age >= 14 && age <= 100 && (
                          <span className={styles.fieldUnit}>{age} años</span>
                        )}
                      </label>
                      <button type="submit" hidden />
                    </form>
                  )}

                  {stepId === "coach" && (
                    <>
                      <h2 className={styles.questionTitle}>¿Quieres un coach que te acompañe?</h2>
                      <p className={styles.questionHint}>Un coach real de tu sede te guía en tus primeras sesiones.</p>
                      <div className={`${styles.optionGrid} ${styles.optionGridTwo}`}>
                        <OptionCard
                          index={0}
                          selected={necesitaCoach === true}
                          icon={<FiUsers />}
                          title="Sí, quiero un coach"
                          subtitle="Te contactamos para tu primera sesión"
                          onClick={() => pickAndAdvance(() => setNecesitaCoach(true))}
                        />
                        <OptionCard
                          index={1}
                          selected={necesitaCoach === false}
                          icon={<FiUser />}
                          title="No, entreno por mi cuenta"
                          subtitle="Atlas y Atenea te ayudan por chat"
                          onClick={() => pickAndAdvance(() => setNecesitaCoach(false))}
                        />
                      </div>
                    </>
                  )}

                  {stepId === "resumen" && (
                    <>
                      <h2 className={styles.questionTitle}>Todo listo para crear tu ambiente</h2>
                      <p className={styles.questionHint}>Revisa tus respuestas. Puedes editar cualquiera.</p>
                      <ul className={styles.summary}>
                        <SummaryRow icon={<FiMapPin />} label="Sede" value={sede ? `${sede.Nombre} · ${sede.Dirección}` : "-"} onEdit={() => edit(0)} />
                        <SummaryRow icon={<FiTarget />} label="Objetivo" value={objetivoInfo?.label || "-"} onEdit={() => edit(1)} />
                        <SummaryRow icon={<FiActivity />} label="Medidas" value={`${estatura} cm · ${peso} kg`} onEdit={() => edit(2)} />
                        <SummaryRow
                          icon={<FiCalendar />}
                          label="Nacimiento"
                          value={`${formatDate(fechaNacimiento)} (${age} años)`}
                          onEdit={() => edit(3)}
                        />
                        <SummaryRow
                          icon={<FiUserCheck />}
                          label="Coach"
                          value={necesitaCoach ? "Sí, quiero un coach" : "No, entreno por mi cuenta"}
                          onEdit={() => edit(4)}
                        />
                      </ul>
                    </>
                  )}

                  <AnimatePresence>
                    {fieldError && (
                      <motion.p
                        className={styles.fieldError}
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                      >
                        {fieldError}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.section>
              </AnimatePresence>
            </div>

            <div className={styles.navRow}>
              <button
                type="button"
                className={styles.backBtn}
                onClick={() => goTo(step - 1)}
                disabled={step === 0}
              >
                <FiArrowLeft /> Atrás
              </button>
              {stepId === "resumen" ? (
                <button type="button" className={styles.primaryBtn} onClick={handleSubmit}>
                  Crear mi ambiente <FiZap />
                </button>
              ) : (
                <button type="button" className={styles.primaryBtn} onClick={next}>
                  Continuar <FiArrowRight />
                </button>
              )}
            </div>
          </div>
        ) : (
          <motion.div
            className={styles.building}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={`${styles.buildRing} ${phase === "done" ? styles.buildRingDone : ""}`}>
              {phase === "done" ? <FiCheck size={38} /> : <span>{progress}%</span>}
            </div>
            <h2 className={styles.questionTitle}>{progressMessage}</h2>
            <p className={styles.questionHint}>
              {phase === "done" ? "Te llevamos a tu panel en un momento." : "Esto toma solo unos segundos."}
            </p>
            <ul className={styles.buildList}>
              {BUILD_TASKS.map((task, i) => {
                const state = phase === "done" || i < buildIndex ? "done" : i === buildIndex ? "doing" : "todo";
                return (
                  <motion.li
                    key={task}
                    data-state={state}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.12 }}
                  >
                    <span className={styles.buildMark}>{state === "done" ? <FiCheck size={13} /> : null}</span>
                    {task}
                  </motion.li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </main>

      {toast.show && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast({ ...toast, show: false })} />
      )}
    </div>
  );
}

// -------------------------------------------------------------- subcomponentes

function OptionCard({
  index,
  selected,
  icon,
  title,
  subtitle,
  onClick,
}: {
  index: number;
  selected: boolean;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      className={`${styles.optionCard} ${selected ? styles.optionCardSelected : ""}`}
      onClick={onClick}
      aria-pressed={selected}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.08 + index * 0.06, duration: 0.35 }}
      whileTap={{ scale: 0.98 }}
    >
      <span className={styles.optionIcon}>{icon}</span>
      <span className={styles.optionText}>
        <strong>{title}</strong>
        {subtitle && <small>{subtitle}</small>}
      </span>
      <span className={styles.optionCheck}>{selected && <FiCheck size={14} />}</span>
    </motion.button>
  );
}

function NumberField({
  id,
  label,
  unit,
  placeholder,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  label: string;
  unit: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className={styles.inputGroup}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.field}>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, 5))}
          autoFocus={autoFocus}
        />
        <span className={styles.fieldUnit}>{unit}</span>
      </div>
    </div>
  );
}

function AnswerChip({ icon, label, onEdit }: { icon: ReactNode; label: string; onEdit: () => void }) {
  return (
    <motion.button
      type="button"
      layout
      className={styles.answerChip}
      onClick={onEdit}
      title="Editar respuesta"
      initial={{ opacity: 0, scale: 0.8, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
    >
      {icon}
      <span>{label}</span>
      <FiCheck className={styles.answerChipCheck} />
    </motion.button>
  );
}

function SummaryRow({
  icon,
  label,
  value,
  onEdit,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onEdit: () => void;
}) {
  return (
    <li className={styles.summaryRow}>
      <span className={styles.optionIcon}>{icon}</span>
      <span className={styles.summaryText}>
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
      <button type="button" className={styles.summaryEdit} onClick={onEdit} aria-label={`Editar ${label}`}>
        <FiEdit2 size={14} />
      </button>
    </li>
  );
}
