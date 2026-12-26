"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useInView, useReducedMotion } from "framer-motion";
import { RobotHead } from "robot-heads";
import type { RobotHeadState } from "robot-heads";
import { formatPhoneticTextForSpeech, type AgentPersona } from "../useAtlasVoice";
import { agentRobotProps, resolveAgentRobotState } from "../agents/agentIdentity";
import styles from "./AgentWelcome.module.css";

const ATLAS_PYTHON_URL = process.env.NEXT_PUBLIC_ATLAS_URL || "http://localhost:8000";

// Mantener sincronizado con apps/atlas-python/scripts/generar_audio_bienvenida.py
const WELCOME_LINES: Record<AgentPersona, string> = {
  atlas:
    "¡Hola! Soy Atlas, bienvenido a FrameGym. Aquí entrenas con coaches reales, clases en vivo y tu progreso medido al detalle.",
  atenea:
    "¡Y yo soy Atenea! Cuando te unas, te ayudamos por chat o por voz con tus rutinas, la tienda y tu membresía. ¡Vamos con todo!",
};

const AGENTS: Array<{
  id: AgentPersona;
  name: string;
  role: string;
  voice: { name: string; rate: string; pitch: string; lang: string };
}> = [
  {
    id: "atlas",
    name: "Atlas",
    role: "Coach digital · táctico",
    voice: { name: "es-CL-LorenzoNeural", rate: "+16%", pitch: "+0Hz", lang: "es-CL" },
  },
  {
    id: "atenea",
    name: "Atenea",
    role: "Coach digital · cómplice",
    voice: { name: "es-CL-CatalinaNeural", rate: "+16%", pitch: "+2Hz", lang: "es-CL" },
  },
];

/** Escribe el texto letra por letra cuando `active` pasa a true. */
function useTypewriter(text: string, active: boolean, instant: boolean, onDone?: () => void) {
  const [count, setCount] = useState(0);
  const doneRef = useRef(onDone);

  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (!active) return;
    if (instant) {
      doneRef.current?.();
      return;
    }
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setCount(i);
      if (i >= text.length) {
        window.clearInterval(id);
        doneRef.current?.();
      }
    }, 26);
    return () => window.clearInterval(id);
  }, [active, instant, text]);

  if (!active) return "";
  return instant ? text : text.slice(0, count);
}

export default function AgentWelcome() {
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.4 });
  const reduceMotion = useReducedMotion() ?? false;

  // Al hacer clic en "Escuchar" se muestran ambas nubes completas (forced).
  const [forced, setForced] = useState(false);
  const [done, setDone] = useState<Record<AgentPersona, boolean>>({ atlas: false, atenea: false });
  const [speaking, setSpeaking] = useState<AgentPersona | null>(null);
  const [loading, setLoading] = useState<AgentPersona | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelRef = useRef(false);
  const audioCache = useRef<Partial<Record<AgentPersona, string | null>>>({});

  // Atlas empieza a escribir al entrar en pantalla; Atenea cuando él termina.
  const active: Record<AgentPersona, boolean> = {
    atlas: inView || forced,
    atenea: done.atlas || forced,
  };
  const instant = reduceMotion || forced;

  const atlasText = useTypewriter(WELCOME_LINES.atlas, active.atlas, instant, () =>
    setDone((d) => ({ ...d, atlas: true })),
  );
  const ateneaText = useTypewriter(WELCOME_LINES.atenea, active.atenea, instant, () =>
    setDone((d) => ({ ...d, atenea: true })),
  );

  const phase = (persona: AgentPersona) =>
    !active[persona] ? "waiting" : done[persona] || instant ? "done" : "typing";

  /** 1) MP3 estático pre-generado, 2) microservicio Atlas (/atlas/tts), 3) null → speechSynthesis. */
  const resolveAudio = useCallback(async (persona: AgentPersona): Promise<string | null> => {
    if (persona in audioCache.current) return audioCache.current[persona] ?? null;

    const staticUrl = `/landing/audio/bienvenida-${persona}.mp3`;
    try {
      const head = await fetch(staticUrl, { method: "HEAD" });
      if (head.ok && (head.headers.get("content-type") || "").includes("audio")) {
        audioCache.current[persona] = staticUrl;
        return staticUrl;
      }
    } catch {
      /* sigue con el microservicio */
    }

    try {
      const agent = AGENTS.find((a) => a.id === persona)!;
      const res = await fetch(`${ATLAS_PYTHON_URL}/atlas/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: WELCOME_LINES[persona],
          voice: agent.voice.name,
          rate: agent.voice.rate,
          pitch: agent.voice.pitch,
          agentPersona: persona,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const b64 = String(data.audioBase64 || "");
        if (b64) {
          const src = b64.startsWith("data:") ? b64 : `data:audio/mpeg;base64,${b64}`;
          audioCache.current[persona] = src;
          return src;
        }
      }
    } catch {
      /* sin microservicio: voz del navegador */
    }

    audioCache.current[persona] = null;
    return null;
  }, []);

  const speakWithBrowser = useCallback((persona: AgentPersona) => {
    return new Promise<void>((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
      const utter = new SpeechSynthesisUtterance(formatPhoneticTextForSpeech(WELCOME_LINES[persona]));
      const voices = window.speechSynthesis.getVoices();
      const voice =
        voices.find((v) => v.lang === "es-CL") ||
        voices.find((v) => v.lang.startsWith("es-419") || v.lang.startsWith("es-US")) ||
        voices.find((v) => v.lang.startsWith("es"));
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || "es-CL";
      utter.rate = 1.1;
      utter.pitch = persona === "atenea" ? 1.15 : 0.95;
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      window.speechSynthesis.speak(utter);
    });
  }, []);

  const playOne = useCallback(
    async (persona: AgentPersona) => {
      setLoading(persona);
      const src = await resolveAudio(persona);
      setLoading(null);
      if (cancelRef.current) return;
      setSpeaking(persona);
      if (src) {
        await new Promise<void>((resolve) => {
          const audio = new Audio(src);
          audioRef.current = audio;
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });
      } else {
        await speakWithBrowser(persona);
      }
      audioRef.current = null;
    },
    [resolveAudio, speakWithBrowser],
  );

  const stop = useCallback(() => {
    cancelRef.current = true;
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(null);
    setLoading(null);
    setIsPlaying(false);
  }, []);

  // El audio solo arranca con un clic del visitante (sin autoplay con sonido).
  const playWelcome = useCallback(async () => {
    if (isPlaying) return stop();
    cancelRef.current = false;
    setIsPlaying(true);
    setForced(true);
    for (const persona of ["atlas", "atenea"] as AgentPersona[]) {
      if (cancelRef.current) break;
      await playOne(persona);
    }
    setSpeaking(null);
    setIsPlaying(false);
  }, [isPlaying, playOne, stop]);

  useEffect(() => stop, [stop]);

  const robotState = (persona: AgentPersona): RobotHeadState => {
    if (loading === persona) return "thinking";
    if (speaking === persona) return "speaking";
    if (phase(persona) === "typing") return "speaking";
    // En reposo (y al terminar de hablar) cada agente muestra su cara oficial:
    // Atlas "searching" y Atenea "thinking".
    return resolveAgentRobotState(persona, "idle");
  };

  const texts: Record<AgentPersona, string> = { atlas: atlasText, atenea: ateneaText };

  return (
    <div ref={rootRef} className={styles.stage} aria-label="Atlas y Atenea te dan la bienvenida">
      <div className={styles.glow} aria-hidden />

      {AGENTS.map((agent, idx) => {
        const visible = active[agent.id];
        return (
          <motion.div
            key={agent.id}
            className={`${styles.agentRow} ${idx === 1 ? styles.agentRowReverse : ""} ${
              speaking === agent.id ? styles.agentRowActive : ""
            }`}
            data-agent={agent.id}
            initial={{ opacity: 0, x: idx === 0 ? -40 : 40 }}
            animate={inView ? { opacity: 1, x: 0 } : undefined}
            transition={{ duration: 0.7, delay: idx * 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.robotWrap}>
              <RobotHead
                {...agentRobotProps(agent.id)}
                state={robotState(agent.id)}
                size={112}
                interactive
                seed={idx * 0.5}
                aria-hidden
              />
              <span className={styles.agentName}>{agent.name}</span>
              <span className={styles.agentRole}>{agent.role}</span>
            </div>

            <AnimatePresence>
              {visible && (
                <motion.p
                  className={styles.bubble}
                  initial={{ opacity: 0, scale: 0.85, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22 }}
                  aria-live="polite"
                >
                  {texts[agent.id]}
                  {phase(agent.id) === "typing" && <span className={styles.caret} aria-hidden />}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}

      <div className={styles.controls}>
        <button type="button" className={styles.playBtn} onClick={playWelcome} aria-pressed={isPlaying}>
          {isPlaying ? (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
              Detener audio
            </>
          ) : (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" />
              </svg>
              Escuchar bienvenida
            </>
          )}
          {isPlaying && (
            <span className={styles.eq} aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
        </button>
        <span className={styles.voiceNote}>Voces chilenas · Atlas y Atenea, tus coaches con IA</span>
      </div>

    </div>
  );
}
