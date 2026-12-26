"use client";

import { useState, useEffect, useRef, useCallback, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { MotionConfig, motion, useScroll, useTransform, useReducedMotion, useMotionValue, useSpring } from "framer-motion";
import styles from "./Home.module.css";
import AgentWelcome from "./components/landing/AgentWelcome";
import StoreCarousel, { type StoreSlide } from "./components/landing/StoreCarousel";
import {
  useStackedSections,
  scrollToStackSection,
  Reveal,
  SplitHeading,
  CountUp,
  FillBar,
} from "./components/landing/landingMotion";

// --- IMÁGENES DEL LANDING ---
import logoMancuerna from "@/public/landing/Mancuerna-Amarilla-Logo.jpg";
import stayFit from "@/public/landing/StayFit.jpg";
import sucursalesImg from "@/public/landing/sede1.jpg";
import rutinasImg from "@/public/landing/clases.jpg";
import membresiasImg from "@/public/landing/membresias.jpg";
import shoppingImg from "@/public/landing/shopping.jpg";
import ThemeToggle from "./components/theme/ThemeToggle";

// --- VIDEOS PROMOCIONALES CLOUDINARY (CARRUSEL DE TIENDA) ---
const STORE_SLIDES: StoreSlide[] = [
  {
    id: "proteinas",
    video:
      "https://res.cloudinary.com/ddjd6lmfw/video/upload/v1793777167/gemini_generated_video_159c6f89.mp4",
    tag: "PROTEÍNAS",
    title: "Proteínas Aisladas & Whey",
    description:
      "Fórmulas hidrolizadas de rápida absorción para maximizar la síntesis proteica post-entreno.",
  },
  {
    id: "energia",
    video:
      "https://res.cloudinary.com/ddjd6lmfw/video/upload/v1793777168/gemini_generated_video_764dc149.mp4",
    tag: "ENERGÍA & FUERZA",
    title: "Creatina Monohidratada & Pre-Workout",
    description: "Incrementa tu explosividad, fuerza máxima y enfoque mental en cada sesión pesada.",
  },
  {
    id: "equipamiento",
    video:
      "https://res.cloudinary.com/ddjd6lmfw/video/upload/v1793820130/gemini_generated_video_2853d206.mp4",
    tag: "EQUIPAMIENTO",
    title: "Straps, Cinturones, Vendas & Shakers",
    description:
      "Accesorios oficiales FrameGym diseñados para proteger tus articulaciones y entrenar al límite.",
  },
];

// --- ICONOS VECTORIALES ---
const MenuIcon = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

const CloseIcon = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const DumbbellIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6.5 6.5 17.5 17.5" />
    <path d="M3 10l7-7" />
    <path d="M14 21l7-7" />
    <path d="m2 6 4-4" />
    <path d="m18 22 4-4" />
  </svg>
);

const CalendarCheckIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
    <path d="m9 16 2 2 4-4" />
  </svg>
);

const ChartLineIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 3v18h18" />
    <path d="m19 9-5 5-4-4-3 3" />
  </svg>
);

const ShoppingBagIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <path d="M3 6h18" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);

const CheckBadgeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

const WebsiteIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 18 15.3 15.3 0 0 1-4-18z" />
  </svg>
);

const MailIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
    <polyline points="22,6 12,13 2,6" />
  </svg>
);

const UserOutlineIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const PinIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
);

const ClockIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </svg>
);

const NAV_SECTIONS = [
  { id: "inicio", label: "Inicio" },
  { id: "clases", label: "Clases" },
  { id: "progreso", label: "Progreso" },
  { id: "tienda", label: "Tienda" },
  { id: "sedes", label: "Sedes" },
  { id: "ubicacion", label: "Ubicación" },
];

const BRANCHES = [
  {
    id: "renca",
    name: "Sede Renca",
    address: "Av. José Manuel Balmaceda 4168, Plaza Renca",
    hours: "Lun a Dom · cierra 22:00",
    tag: "Sede Destacada",
    highlights: ["Sala de boxeo con sacos pro", "Punto de retiro Tienda"],
    mapEmbed:
      "https://www.google.com/maps?q=Av.+Jose+Manuel+Balmaceda+4168,+Renca,+Chile&z=16&output=embed",
  },
  {
    id: "santiago",
    name: "Sede Central · Santiago",
    address: "Av. Independencia 808, Mall Barrio Independencia",
    hours: "Lun a Dom · cierra 23:00",
    tag: "Sede Central",
    highlights: ["Horario extendido", "Zona funcional y peso libre"],
    mapEmbed:
      "https://www.google.com/maps?q=Av.+Independencia+808,+Independencia,+Santiago,+Chile&z=16&output=embed",
  },
  {
    id: "batuco",
    name: "Sede Norte · Batuco",
    address: "Av. Garibaldi 474, Lampa - Batuco",
    hours: "Lun a Dom · cierra 22:00",
    tag: "Zona Norte",
    highlights: ["Clases grupales", "Cardio y tonificación"],
    mapEmbed:
      "https://www.google.com/maps?q=Garibaldi+474,+Batuco,+Lampa,+Chile&z=16&output=embed",
  },
];

const directionsUrl = (address: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address}, Chile`)}`;

const DISCIPLINES = ["Boxeo", "Kick Boxing", "Funcional", "Zumba", "Aeróbico", "GAP", "Pilates", "Core & Flex", "Sesiones 1 a 1", "Peso libre"];

const CLASS_CARDS = [
  {
    badge: "CLASES GRUPALES",
    duration: "50 - 60 MIN",
    title: "Kick Boxing, Boxeo & Funcional",
    text: "Quema calorías, mejora tu coordinación y libera estrés en salas equipadas con sacos profesionales y cupos en vivo.",
    pills: ["Boxeo", "Kick Boxing", "Zumba", "Aeróbico"],
    silver: false,
  },
  {
    badge: "TONIFICACIÓN & CORE",
    duration: "50 MIN",
    title: "Pilates, GAP & Movilidad",
    text: "Fortalece glúteos, abdomen y piernas con sesiones guiadas orientadas a la postura, control muscular y prevención de lesiones.",
    pills: ["Clases de GAP", "Pilates", "Core & Flex"],
    silver: false,
  },
  {
    badge: "EXCLUSIVO PLAN ADVANCE",
    duration: "HASTA 90 MIN",
    title: "Sesiones Privadas 1 a 1 con Coach",
    text: "Solicita tu bloque personalizado en el horario de tu sucursal. Tu entrenador aprueba la sesión con comentarios y enfoque técnico.",
    pills: ["1 a 1 Personalizado", "Evaluación Técnica", "Seguimiento Directo"],
    silver: true,
  },
];

const CLASS_STEPS = [
  { n: "01", title: "Elige tu sede", text: "Tu horario se filtra por la sucursal de tu membresía." },
  { n: "02", title: "Reserva en vivo", text: "Ves los cupos disponibles al instante y aseguras el tuyo." },
  { n: "03", title: "Entrena y suma", text: "Cada clase se registra en tu historial de progreso." },
];

const PROGRESS_FEATURES = [
  {
    title: "Control de Peso, Medidas y Objetivos",
    text: "Registra tu evolución física, porcentaje de grasa e historial de asistencia clase a clase.",
  },
  {
    title: "Enciclopedia Interactiva WikiMuscle",
    text: "Consulta la técnica correcta de cada ejercicio por grupo muscular con guías paso a paso.",
  },
  {
    title: "Sincronización con tu Sede Asignada",
    text: "Tu perfil conecta tus métricas con el Coach de tu sucursal FrameGym.",
  },
];

const STORE_PERKS = [
  { title: "Retiro en tu sede", text: "Compra online y retira con código QR." },
  { title: "Pago Webpay Plus", text: "Débito, crédito y prepago con Transbank." },
  { title: "Asesoría con IA", text: "Atlas y Atenea te recomiendan productos." },
];

/** Tarjeta con inclinación 3D que sigue al cursor. */
function TiltCard({ children, className }: { children: ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion() ?? false;
  const rx = useSpring(useMotionValue(0), { stiffness: 200, damping: 20 });
  const ry = useSpring(useMotionValue(0), { stiffness: 200, damping: 20 });

  const onMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ry.set(px * 10);
    rx.set(-py * 10);
    e.currentTarget.style.setProperty("--mx", `${(px + 0.5) * 100}%`);
    e.currentTarget.style.setProperty("--my", `${(py + 0.5) * 100}%`);
  };
  const onLeave = () => {
    rx.set(0);
    ry.set(0);
  };

  return (
    <motion.div
      className={className}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {children}
    </motion.div>
  );
}

export default function HomePage() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("inicio");
  const [selectedBranch, setSelectedBranch] = useState(BRANCHES[0]);
  const stackRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion() ?? false;

  useStackedSections(stackRef);

  // Parallax del hero
  const { scrollYProgress: heroProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const glowY = useTransform(heroProgress, [0, 1], ["0%", "60%"]);
  const stayFitRotate = useTransform(heroProgress, [0, 1], [-6, 8]);
  const bentoY = useTransform(heroProgress, [0, 1], [60, -40]);

  // Barra de progreso de lectura bajo el header
  const { scrollYProgress } = useScroll();
  const readingBar = useSpring(scrollYProgress, { stiffness: 120, damping: 25 });

  const goTo = useCallback(
    (sectionId: string) => (e?: ReactMouseEvent) => {
      e?.preventDefault();
      setActiveSection(sectionId);
      setIsMenuOpen(false);
      scrollToStackSection(sectionId, !reduceMotion);
    },
    [reduceMotion],
  );

  const showOnMap = (branch: (typeof BRANCHES)[number]) => {
    setSelectedBranch(branch);
    goTo("ubicacion")();
  };

  // Scroll-spy: con secciones apiladas, la activa es la última cuyo borde superior pasó la mitad de la pantalla.
  useEffect(() => {
    let frame = 0;
    const handle = () => {
      frame = 0;
      const mid = window.innerHeight * 0.5;
      let current = NAV_SECTIONS[0].id;
      for (const item of NAV_SECTIONS) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= mid) current = item.id;
      }
      setActiveSection(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(handle);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    handle();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.pageWrapper}>
        {/* =================================================================
            HEADER FIJO CON ILUMINACIÓN DINÁMICA SEGÚN LA SECCIÓN ACTIVA
           ================================================================= */}
        <header className={`${styles.header} fg-dark-scope`}>
          <a href="#inicio" className={styles.logoContainer} onClick={goTo("inicio")}>
            <Image src={logoMancuerna} alt="FrameGym Logo" width={42} height={42} className={styles.logoImg} />
            <span className={styles.logoText}>
              FRAME<span className={styles.logoTextAccent}>GYM</span>
            </span>
          </a>

          <ThemeToggle className={styles.mobileThemeToggle} />

          <button
            className={styles.menuButton}
            onClick={() => setIsMenuOpen((o) => !o)}
            aria-label={isMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isMenuOpen}
          >
            {isMenuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>

          <nav className={`${styles.navbarPill} ${isMenuOpen ? styles.navOpen : ""}`}>
            {NAV_SECTIONS.map((sec) => {
              const isActive = activeSection === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
                  aria-current={isActive ? "true" : undefined}
                  onClick={goTo(sec.id)}
                >
                  {sec.label}
                </a>
              );
            })}

            <div className={styles.mobileAuthButton}>
              <Link href="/login" className={styles.btnLoginMobile} onClick={() => setIsMenuOpen(false)}>
                Iniciar Sesión
              </Link>
            </div>
          </nav>

          <div className={styles.desktopAuthButtons}>
            <ThemeToggle />
            <Link href="/login" className={styles.btnLogin}>
              <UserOutlineIcon />
              <span>Iniciar Sesión</span>
            </Link>
          </div>

          <motion.div className={styles.readingBar} style={{ scaleX: readingBar }} aria-hidden />
        </header>

        <div ref={stackRef} className={styles.stack}>
          {/* =================================================================
              1. HERO: LLAMADO A LA ACCIÓN + BIENVENIDA DE ATLAS Y ATENEA + RESUMEN
             ================================================================= */}
          <section id="inicio" ref={heroRef} data-stack className={`${styles.stackSection} ${styles.heroSection}`}>
            <motion.div className={styles.heroGlowA} style={{ y: glowY }} aria-hidden />
            <motion.div className={styles.heroGlowB} style={{ y: glowY }} aria-hidden />

            <div className={styles.heroGrid}>
              <div className={styles.heroContent}>
                <Reveal y={20}>
                  <span className={styles.heroEyebrow}>
                    <span className={styles.liveDot} aria-hidden /> Independencia · Renca · Batuco
                  </span>
                </Reveal>

                <div className={styles.heroTitleWrapper}>
                  <motion.div className={styles.stayFitContainer} style={{ rotate: stayFitRotate }}>
                    <Image src={stayFit} alt="" width={280} height={140} className={styles.stayFitImg} priority />
                  </motion.div>
                  <SplitHeading
                    as="h1"
                    text="BUSCA TU"
                    highlight="MEJOR VERSIÓN"
                    className={styles.mainHeading}
                    highlightClassName={styles.highlightText}
                  />
                </div>

                <Reveal delay={0.35} y={24}>
                  <p className={styles.heroSubtitle}>
                    Clases en vivo, coaches reales, progreso medido y una tienda con retiro en tu sede.
                    Todo en una sola cuenta.
                  </p>
                </Reveal>

                <Reveal delay={0.5} y={24}>
                  <div className={styles.heroButtonsRow}>
                    <Link href="/register" className={styles.ctaButton}>
                      <span>REGÍSTRATE AHORA</span>
                    </Link>
                    <a href="#clases" className={styles.secondaryHeroBtn} onClick={goTo("clases")}>
                      EXPLORAR ECOSISTEMA
                    </a>
                  </div>
                </Reveal>

                <Reveal delay={0.65} y={24}>
                  <dl className={styles.heroStats}>
                    <div>
                      <dt>Sedes</dt>
                      <dd><CountUp to={3} /></dd>
                    </div>
                    <div>
                      <dt>Disciplinas</dt>
                      <dd><CountUp to={8} suffix="+" /></dd>
                    </div>
                    <div>
                      <dt>Planes</dt>
                      <dd><CountUp to={6} /></dd>
                    </div>
                    <div>
                      <dt>Coaches IA</dt>
                      <dd><CountUp to={2} /></dd>
                    </div>
                  </dl>
                </Reveal>
              </div>

              <Reveal delay={0.2} x={40} y={0} className={styles.heroAgents}>
                <AgentWelcome />
              </Reveal>
            </div>

            {/* Cinta de disciplinas */}
            <div className={styles.marquee} aria-hidden>
              <div className={styles.marqueeTrack}>
                {[...DISCIPLINES, ...DISCIPLINES].map((d, i) => (
                  <span key={i}>
                    {d} <DumbbellIcon />
                  </span>
                ))}
              </div>
            </div>

            {/* Resumen del ecosistema */}
            <div className={styles.summaryBlock}>
              <Reveal>
                <div className={styles.sectionHeaderCenter}>
                  <span className={styles.sectionTag}>RESUMEN</span>
                  <SplitHeading text="TODO TU ENTRENAMIENTO," highlight="EN UN SOLO LUGAR" highlightClassName={styles.textYellow} />
                </div>
              </Reveal>
              <motion.div className={styles.servicesGrid} style={{ y: reduceMotion ? 0 : bentoY }}>
                <Reveal className={styles.gridItemLarge}>
                  <a href="#clases" className={styles.gridLink} onClick={goTo("clases")}>
                    <Image src={rutinasImg} alt="Clase de boxeo en FrameGym" fill sizes="(max-width: 900px) 100vw, 60vw" className={styles.gridImg} />
                    <div className={styles.gridOverlay}>
                      <h3>RUTINAS / CLASES</h3>
                      <p>Programas personalizados y sesiones 1 a 1</p>
                    </div>
                  </a>
                </Reveal>
                <Reveal delay={0.12} className={styles.gridItemSmall}>
                  <Link href="/register" className={styles.gridLink}>
                    <Image src={membresiasImg} alt="Recepción de membresías FrameGym" fill sizes="(max-width: 900px) 100vw, 30vw" className={styles.gridImg} />
                    <div className={styles.gridOverlay}>
                      <h3>MEMBRESÍAS</h3>
                      <p>6 planes: de Estudiante a Anual Élite</p>
                    </div>
                  </Link>
                </Reveal>
                <Reveal delay={0.24} className={styles.gridItemSmall}>
                  <a href="#tienda" className={styles.gridLink} onClick={goTo("tienda")}>
                    <Image src={shoppingImg} alt="Suplementos de la tienda FrameGym" fill sizes="(max-width: 900px) 100vw, 30vw" className={styles.gridImg} />
                    <div className={styles.gridOverlay}>
                      <h3>STORE</h3>
                      <p>Suplementación y accesorios</p>
                    </div>
                  </a>
                </Reveal>
              </motion.div>
            </div>
          </section>

          {/* =================================================================
              2. CLASES GRUPALES Y SESIONES 1 A 1
             ================================================================= */}
          <section id="clases" data-stack className={`${styles.stackSection} ${styles.classesSection}`}>
            <div className={styles.sectionInner}>
              <Reveal>
                <div className={styles.sectionHeaderCenter}>
                  <span className={styles.sectionTag}>
                    <CalendarCheckIcon /> HORARIO INTERACTIVO EN VIVO
                  </span>
                  <SplitHeading text="CLASES GRUPALES Y" highlight="SESIONES 1 A 1" highlightClassName={styles.textYellow} />
                  <p>
                    Reserva tu cupo en tiempo real. Disciplinas de alto rendimiento y entrenamientos
                    privados con el Coach de tu sede.
                  </p>
                </div>
              </Reveal>

              <div className={styles.classesCardsGrid}>
                {CLASS_CARDS.map((c, i) => (
                  <Reveal key={c.title} delay={i * 0.14} y={70}>
                    <TiltCard className={`${styles.showcaseCard} ${c.silver ? styles.showcaseCardSilver : ""}`}>
                      <span className={styles.cardIndex} aria-hidden>0{i + 1}</span>
                      <div className={styles.cardBadgeRow}>
                        <span className={c.silver ? styles.silverTagPill : styles.goldTagPill}>{c.badge}</span>
                        <span className={styles.durationText}>{c.duration}</span>
                      </div>
                      <h3>{c.title}</h3>
                      <p>{c.text}</p>
                      <div className={styles.disciplinePillsWrap}>
                        {c.pills.map((p) => (
                          <span key={p}>{p}</span>
                        ))}
                      </div>
                    </TiltCard>
                  </Reveal>
                ))}
              </div>

              <ol className={styles.stepsRow}>
                {CLASS_STEPS.map((s, i) => (
                  <Reveal as="li" key={s.n} delay={0.2 + i * 0.15} x={-30} y={0} className={styles.stepItem}>
                    <span className={styles.stepNumber}>{s.n}</span>
                    <div>
                      <h4>{s.title}</h4>
                      <p>{s.text}</p>
                    </div>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>

          {/* =================================================================
              3. PROGRESO FÍSICO Y WIKIMUSCLE
             ================================================================= */}
          <section id="progreso" data-stack className={`${styles.stackSection} ${styles.progressSection}`}>
            <div className={`${styles.sectionInner} ${styles.progressGrid}`}>
              <div className={styles.progressInfoCol}>
                <Reveal>
                  <span className={styles.sectionTag}>
                    <ChartLineIcon /> SEGUIMIENTO INTELIGENTE
                  </span>
                </Reveal>
                <SplitHeading text="MIDE CADA AVANCE DE TU" highlight="TRANSFORMACIÓN." highlightClassName={styles.textYellow} />
                <Reveal delay={0.15}>
                  <p className={styles.sectionLead}>
                    Un panel de <strong>Progreso Corporal</strong>, <strong>Rutinas Dinámicas</strong> y la
                    enciclopedia biomecánica <strong>WikiMuscle</strong> para entrenar con ciencia y precisión.
                  </p>
                </Reveal>

                <div className={styles.progressFeaturesStack}>
                  {PROGRESS_FEATURES.map((f, i) => (
                    <Reveal key={f.title} delay={0.2 + i * 0.12} x={-40} y={0}>
                      <div className={styles.progressFeatureRow}>
                        <div className={styles.featureCheckCircle}>
                          <CheckBadgeIcon />
                        </div>
                        <div>
                          <h4>{f.title}</h4>
                          <p>{f.text}</p>
                        </div>
                      </div>
                    </Reveal>
                  ))}
                </div>
              </div>

              <motion.div
                className={styles.progressMockupCard}
                initial={{ opacity: 0, rotateX: 25, y: 80, scale: 0.92 }}
                whileInView={{ opacity: 1, rotateX: 0, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformPerspective: 1200 }}
              >
                <div className={styles.mockupHeader}>
                  <div>
                    <span className={styles.mockupSub}>PANEL DEL ATLETA · EJEMPLO</span>
                    <h4>Resumen de Progreso Mensual</h4>
                  </div>
                  <span className={styles.mockupLivePill}>PLAN ADVANCE</span>
                </div>

                <div className={styles.mockupStatsRow}>
                  <div className={styles.mockupStatBox}>
                    <span>Asistencia Mensual</span>
                    <strong><CountUp to={94} suffix="%" /></strong>
                    <small>+12% vs mes anterior</small>
                  </div>
                  <div className={styles.mockupStatBox}>
                    <span>Clases Completadas</span>
                    <strong><CountUp to={18} /> / 20</strong>
                    <small>Máx. 2 clases por día</small>
                  </div>
                  <div className={styles.mockupStatBox}>
                    <span>Objetivo Activo</span>
                    <strong>Definición</strong>
                    <small>Seguimiento 1 a 1</small>
                  </div>
                </div>

                <div className={styles.mockupBarsContainer}>
                  {[
                    { label: "Fuerza Tren Superior", value: 85 },
                    { label: "Resistencia Cardiovascular", value: 92 },
                    { label: "Constancia Semanal", value: 100 },
                  ].map((b) => (
                    <div key={b.label} className={styles.mockupBarRow}>
                      <div className={styles.mockupBarLabels}>
                        <span>{b.label}</span>
                        <strong><CountUp to={b.value} suffix="%" /></strong>
                      </div>
                      <FillBar percent={b.value} className={styles.mockupBarTrack} fillClassName={styles.mockupBarFill} />
                    </div>
                  ))}
                </div>

                <svg className={styles.mockupSpark} viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden>
                  <motion.path
                    d="M0 60 C 40 55, 60 40, 90 44 S 150 20, 180 28 S 240 8, 300 10"
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="3"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    whileInView={{ pathLength: 1 }}
                    viewport={{ once: true, amount: 0.8 }}
                    transition={{ duration: 1.8, ease: "easeInOut", delay: 0.3 }}
                  />
                </svg>
              </motion.div>
            </div>
          </section>

          {/* =================================================================
              4. TIENDA: CARRUSEL DE VIDEOS
             ================================================================= */}
          <section id="tienda" data-stack className={`${styles.stackSection} ${styles.storeSection}`}>
            <div className={styles.sectionInner}>
              <Reveal>
                <div className={styles.sectionHeaderCenter}>
                  <span className={styles.sectionTag}>
                    <ShoppingBagIcon /> FRAMEGYM STORE
                  </span>
                  <SplitHeading text="SUPLEMENTACIÓN Y" highlight="EQUIPAMIENTO PRO" highlightClassName={styles.textYellow} />
                  <p>
                    Productos certificados para tu recuperación y rendimiento, disponibles desde tu cuenta
                    con retiro directo en tu sede.
                  </p>
                </div>
              </Reveal>

              <Reveal delay={0.15} y={60}>
                <StoreCarousel slides={STORE_SLIDES} />
              </Reveal>

              <div className={styles.perksRow}>
                {STORE_PERKS.map((p, i) => (
                  <Reveal key={p.title} delay={0.1 + i * 0.12}>
                    <div className={styles.perkItem}>
                      <CheckBadgeIcon />
                      <div>
                        <strong>{p.title}</strong>
                        <span>{p.text}</span>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* =================================================================
              5. SEDES Y COMUNIDAD
             ================================================================= */}
          <section id="sedes" data-stack className={`${styles.stackSection} ${styles.branchesSection}`}>
            <div className={styles.sectionInner}>
              <div className={styles.aboutContainer}>
                <div className={styles.aboutText}>
                  <Reveal>
                    <span className={styles.sectionTag}>NUESTRAS SEDES</span>
                  </Reveal>
                  <SplitHeading text="MÁS QUE UN GIMNASIO," highlight="UNA COMUNIDAD." highlightClassName={styles.textYellow} />
                  <Reveal delay={0.15}>
                    <p className={styles.sectionLead}>
                      En <strong>FRAMEGYM</strong> el fitness es un viaje personal que se disfruta mejor en
                      compañía: instalaciones de vanguardia, entrenadores expertos y un ambiente que motiva.
                    </p>
                  </Reveal>
                  <ul className={styles.featuresList}>
                    {[
                      "Equipamiento biomecánico de última generación",
                      "Zonas de peso libre, funcional, boxeo y cardio",
                      "Monitoreo de clases en tiempo real y seguridad",
                    ].map((t, i) => (
                      <Reveal as="li" key={t} delay={0.2 + i * 0.1} x={-30} y={0}>
                        <CheckBadgeIcon /> {t}
                      </Reveal>
                    ))}
                  </ul>
                </div>
                <motion.div
                  className={styles.aboutImgPlaceholder}
                  initial={{ clipPath: "inset(12% 12% 12% 12% round 28px)", scale: 1.08 }}
                  whileInView={{ clipPath: "inset(0% 0% 0% 0% round 28px)", scale: 1 }}
                  viewport={{ once: true, amount: 0.35 }}
                  transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Image src={sucursalesImg} alt="Interior de una sede FrameGym" fill sizes="(max-width: 900px) 100vw, 45vw" className={styles.aboutImg} />
                </motion.div>
              </div>

              <div className={styles.branchCardsGrid}>
                {BRANCHES.map((b, i) => (
                  <Reveal key={b.id} delay={i * 0.14} y={60}>
                    <article className={styles.branchCard}>
                      <div className={styles.branchCardTop}>
                        <Image src={logoMancuerna} alt="" width={36} height={36} className={styles.locDumbbellImg} />
                        <span className={styles.locBranchTag}>{b.tag}</span>
                      </div>
                      <h3>{b.name}</h3>
                      <p className={styles.branchMeta}>
                        <PinIcon /> {b.address}
                      </p>
                      <p className={styles.branchMeta}>
                        <ClockIcon /> {b.hours}
                      </p>
                      <ul className={styles.branchHighlights}>
                        {b.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                      <button type="button" className={styles.branchMapBtn} onClick={() => showOnMap(b)}>
                        Ver en el mapa <span aria-hidden>→</span>
                      </button>
                    </article>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* =================================================================
              6. DÓNDE ENCONTRARNOS: MAPA + CONTACTO
             ================================================================= */}
          <section id="ubicacion" data-stack className={`${styles.stackSection} ${styles.locationsSection}`}>
            <div className={styles.sectionInner}>
              <Reveal>
                <div className={styles.sectionHeaderCenter}>
                  <span className={styles.sectionTag}>DÓNDE ENCONTRARNOS</span>
                  <SplitHeading text="ENCUENTRA TU" highlight="FRAMEGYM" highlightClassName={styles.textYellow} />
                </div>
              </Reveal>

              <Reveal delay={0.1}>
                <div className={styles.branchTabs} role="tablist" aria-label="Elegir sede">
                  {BRANCHES.map((b) => {
                    const isSelected = selectedBranch.id === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        className={`${styles.branchTab} ${isSelected ? styles.branchTabActive : ""}`}
                        onClick={() => setSelectedBranch(b)}
                      >
                        {isSelected && <motion.span layoutId="branchTabPill" className={styles.branchTabPill} />}
                        <span className={styles.branchTabLabel}>{b.name}</span>
                      </button>
                    );
                  })}
                </div>
              </Reveal>

              <div className={styles.locationsGrid}>
                <Reveal y={50} className={styles.mapContainer}>
                  <iframe
                    key={selectedBranch.id}
                    title={`Mapa de ${selectedBranch.name}`}
                    src={selectedBranch.mapEmbed}
                    width="100%"
                    height="100%"
                    style={{ border: 0 }}
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                  <div className={styles.mapDumbbellMarkerOverlay}>
                    <div className={styles.markerPulseRing} />
                    <div className={styles.markerPinBadge}>
                      <Image src={logoMancuerna} alt="" width={38} height={38} className={styles.markerLogoImg} />
                    </div>
                  </div>
                </Reveal>

                <div className={styles.contactCol}>
                  <Reveal delay={0.1} x={40} y={0}>
                    <div className={styles.contactCard}>
                      <span className={styles.contactIcon}><PinIcon /></span>
                      <div>
                        <span className={styles.contactLabel}>Dirección</span>
                        <p>{selectedBranch.address}</p>
                      </div>
                    </div>
                  </Reveal>
                  <Reveal delay={0.2} x={40} y={0}>
                    <div className={styles.contactCard}>
                      <span className={styles.contactIcon}><ClockIcon /></span>
                      <div>
                        <span className={styles.contactLabel}>Horario</span>
                        <p>{selectedBranch.hours}</p>
                      </div>
                    </div>
                  </Reveal>
                  <Reveal delay={0.3} x={40} y={0}>
                    <div className={styles.contactCard}>
                      <span className={styles.contactIcon}><MailIcon /></span>
                      <div>
                        <span className={styles.contactLabel}>Contacto</span>
                        <p>
                          <a href="mailto:framegymcorp@gmail.com">framegymcorp@gmail.com</a>
                        </p>
                      </div>
                    </div>
                  </Reveal>
                  <Reveal delay={0.4} x={40} y={0}>
                    <a
                      href={directionsUrl(selectedBranch.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.ctaButton}
                    >
                      <span>CÓMO LLEGAR</span>
                    </a>
                  </Reveal>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* =================================================================
            FOOTER
           ================================================================= */}
        <footer className={styles.footer}>
          <div className={styles.footerCta}>
            <SplitHeading text="TU MEJOR VERSIÓN" highlight="EMPIEZA HOY" highlightClassName={styles.textYellow} />
            <Link href="/register" className={styles.ctaButton}>
              <span>REGÍSTRATE AHORA</span>
            </Link>
          </div>
          <div className={styles.footerContent}>
            <div className={styles.footerBrand}>
              <div className={styles.logoContainer}>
                <Image src={logoMancuerna} alt="FrameGym Logo" width={40} height={40} className={styles.logoImg} />
                <span className={styles.logoText}>
                  FRAME<span className={styles.logoTextAccent}>GYM</span>
                </span>
              </div>
              <p>Tu mejor versión empieza aquí. Entrena inteligente.</p>
            </div>

            <div className={styles.footerLinks}>
              <div className={styles.footerItem}>
                <div className={styles.footerIconBox}>
                  <WebsiteIcon />
                </div>
                <div>
                  <span>Website</span>
                  <p>www.framegym.cl</p>
                </div>
              </div>
              <div className={styles.footerItem}>
                <div className={styles.footerIconBox}>
                  <MailIcon />
                </div>
                <div>
                  <span>Contacto</span>
                  <p>framegymcorp@gmail.com</p>
                </div>
              </div>
            </div>
          </div>
          <div className={styles.footerBottom}>
            <p>© 2026 FrameGym Corp. Todos los derechos reservados.</p>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
