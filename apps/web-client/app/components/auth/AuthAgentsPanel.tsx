"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { RobotHead } from "robot-heads";
import type { RobotHeadState } from "robot-heads";
import type { AgentPersona } from "../useAtlasVoice";
import { agentRobotProps, resolveAgentRobotState } from "../agents/agentIdentity";
import logoMancuerna from "@/public/images/Mancuerna-Amarilla-Logo.jpg";
import styles from "./AuthAgentsPanel.module.css";

/**
 * Panel de bienvenida con Atlas y Atenea para login, registro y el formulario
 * de personalización. Sigue el tema claro/oscuro (no usa .fg-dark-scope).
 *
 * - `lines`: lo que dice cada agente. Al cambiar, la nube se vuelve a escribir.
 * - `mood`: cómo reaccionan los robots a lo que pasa en el formulario.
 */
export type AgentsMood = "idle" | "listening" | "working" | "happy" | "error";

export type AgentLines = Record<AgentPersona, string>;

interface Props {
  kicker: string;
  headline: ReactNode;
  description?: string;
  lines: AgentLines;
  mood?: AgentsMood;
  /** Bloque opcional bajo los agentes (p. ej. la barra de progreso de form-per). */
  footer?: ReactNode;
  /** Variante compacta para pantallas con poco alto (form-per). */
  compact?: boolean;
}

const AGENTS: Array<{ id: AgentPersona; name: string; role: string }> = [
  { id: "atlas", name: "Atlas", role: "Coach táctico" },
  { id: "atenea", name: "Atenea", role: "Coach cómplice" },
];

/**
 * Escribe `text` letra por letra cuando `active` pasa a true. Si el texto
 * cambia, vuelve a empezar desde cero.
 */
function useTypewriter(text: string, active: boolean, instant: boolean, onDone?: () => void) {
  const [count, setCount] = useState(0);
  const [prevText, setPrevText] = useState(text);
  if (prevText !== text) {
    setPrevText(text);
    setCount(0);
  }
  const doneRef = useRef(onDone);

  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (!active) return;
    let i = 0;
    const id = window.setInterval(
      () => {
        i = instant ? text.length : i + 1;
        setCount(i);
        if (i >= text.length) {
          window.clearInterval(id);
          doneRef.current?.();
        }
      },
      instant ? 0 : 22,
    );
    return () => window.clearInterval(id);
  }, [active, instant, text]);

  return active ? text.slice(0, count) : "";
}

function stateFor(persona: AgentPersona, mood: AgentsMood, typing: boolean): RobotHeadState {
  if (mood === "working") return "working";
  if (mood === "happy") return "happy";
  if (mood === "error") return "error";
  if (typing) return "speaking";
  if (mood === "listening") return "listening";
  return resolveAgentRobotState(persona, "idle");
}

export default function AuthAgentsPanel({
  kicker,
  headline,
  description,
  lines,
  mood = "idle",
  footer,
  compact = false,
}: Props) {
  const reduceMotion = useReducedMotion() ?? false;

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), reduceMotion ? 0 : 450);
    return () => window.clearTimeout(t);
  }, [reduceMotion]);

  return (
    <aside className={`${styles.panel} ${compact ? styles.compact : ""}`} aria-label="Atlas y Atenea te dan la bienvenida">
      <div className={styles.bgGrid} aria-hidden />
      <div className={styles.bgGlowGold} aria-hidden />
      <div className={styles.bgGlowPink} aria-hidden />

      <div className={styles.top}>
        <Link href="/" className={styles.logoBadge}>
          <Image src={logoMancuerna} alt="FrameGym" width={32} height={32} className={styles.logoImg} priority />
          <span className={styles.logoText}>
            FRAME<span className={styles.logoAccent}>GYM</span>
          </span>
        </Link>

        <motion.div
          className={styles.heroText}
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={styles.kickerRow}>
            <span className={styles.kickerLine} />
            <span className={styles.kickerLabel}>{kicker}</span>
          </div>
          <h1 className={styles.headline}>{headline}</h1>
          {description && <p className={styles.description}>{description}</p>}
        </motion.div>
      </div>

      <AgentsStage
        lines={lines}
        mood={mood}
        compact={compact}
        mounted={mounted}
        reduceMotion={reduceMotion}
      />

      <div className={styles.bottom}>
        {footer ?? (
          <>
            <div className={styles.bottomDivider} />
            <span className={styles.caption}>DISCIPLINA HOY. RESULTADOS MAÑANA.</span>
          </>
        )}
      </div>
    </aside>
  );
}

function AgentsStage({
  lines,
  mood,
  compact,
  mounted,
  reduceMotion,
}: {
  lines: AgentLines;
  mood: AgentsMood;
  compact: boolean;
  mounted: boolean;
  reduceMotion: boolean;
}) {
  // Atlas habla primero; Atenea responde cuando él termina.
  const [atlasDone, setAtlasDone] = useState(false);
  const [ateneaDone, setAteneaDone] = useState(false);
  const linesKey = `${lines.atlas}|${lines.atenea}`;
  const [prevKey, setPrevKey] = useState(linesKey);
  if (prevKey !== linesKey) {
    setPrevKey(linesKey);
    setAtlasDone(false);
    setAteneaDone(false);
  }

  const atlasText = useTypewriter(lines.atlas, mounted, reduceMotion, () => setAtlasDone(true));
  const ateneaText = useTypewriter(lines.atenea, mounted && (atlasDone || !lines.atlas), reduceMotion, () =>
    setAteneaDone(true),
  );

  const texts: Record<AgentPersona, string> = { atlas: atlasText, atenea: ateneaText };
  const typing: Record<AgentPersona, boolean> = {
    atlas: mounted && !atlasDone && !!lines.atlas,
    atenea: mounted && atlasDone && !ateneaDone && !!lines.atenea,
  };

  return (
    <div className={styles.stage}>
      <div className={styles.orbit} aria-hidden />
      {AGENTS.map((agent, idx) => {
        const text = texts[agent.id];
        return (
          <motion.div
            key={agent.id}
            className={`${styles.agentRow} ${idx === 1 ? styles.agentRowReverse : ""}`}
            data-agent={agent.id}
            initial={reduceMotion ? false : { opacity: 0, x: idx === 0 ? -48 : 48, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.15 + idx * 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.div
              className={styles.robotWrap}
              animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 3.6 + idx * 0.6, repeat: Infinity, ease: "easeInOut", delay: idx * 0.8 }}
            >
              <span className={styles.robotHalo} aria-hidden />
              <RobotHead
                {...agentRobotProps(agent.id)}
                state={stateFor(agent.id, mood, typing[agent.id])}
                size={compact ? 84 : 104}
                interactive
                seed={idx * 0.5}
                aria-hidden
              />
              <span className={styles.agentName}>{agent.name}</span>
              <span className={styles.agentRole}>{agent.role}</span>
            </motion.div>

            <AnimatePresence mode="popLayout">
              {text && (
                <motion.p
                  key={lines[agent.id]}
                  className={styles.bubble}
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.85, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22 }}
                  aria-live="polite"
                >
                  {text}
                  {typing[agent.id] && <span className={styles.caret} aria-hidden />}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
    </div>
  );
}
