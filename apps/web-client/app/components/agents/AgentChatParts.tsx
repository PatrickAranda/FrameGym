'use client';

import { useEffect, useMemo, useState } from 'react';
import { FiCheck, FiSquare } from 'react-icons/fi';
import type { AgentPersona } from '../useAtlasVoice';
import type { AgentChatTheme } from './chatThemes';
import { formatClock, formatDayLabel, formatFullDateTime } from './chatTime';

/* ------------------------------------------------------------------ */
/* Selector de tema                                                    */
/* ------------------------------------------------------------------ */

export function ChatThemePicker({
  agentTitle,
  themes,
  themeId,
  onSelect,
}: {
  agentTitle: string;
  themes: AgentChatTheme[];
  themeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="ac-theme-section">
      <span className="ac-theme-title" id="ac-theme-title">
        Tema de {agentTitle}
      </span>
      <div
        className="ac-theme-grid"
        role="radiogroup"
        aria-labelledby="ac-theme-title"
      >
        {themes.map((t) => {
          const active = t.id === themeId;
          const [bg, accent, user] = t.swatch;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              className="ac-theme-card"
              title={t.description}
              onClick={() => onSelect(t.id)}
            >
              <span
                className="ac-theme-preview"
                style={{ background: bg }}
                aria-hidden
              >
                <span
                  style={{
                    background: `color-mix(in srgb, ${accent} 30%, ${bg})`,
                  }}
                />
                <span
                  style={{
                    background: `linear-gradient(90deg, ${accent}, ${user})`,
                  }}
                />
              </span>
              <span className="ac-theme-name">{t.name}</span>
              {active && (
                <span className="ac-theme-check" aria-hidden>
                  <FiCheck size={9} strokeWidth={4} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fecha y hora de los mensajes                                        */
/* ------------------------------------------------------------------ */

export function ChatDaySeparator({ at }: { at: number }) {
  return (
    <div className="ac-day-sep" role="separator">
      <span>{formatDayLabel(at)}</span>
    </div>
  );
}

export function ChatMessageMeta({
  at,
  author,
}: {
  at?: number;
  author: string;
}) {
  if (typeof at !== 'number') return null;
  const iso = new Date(at).toISOString();
  return (
    <span className="ac-msg-meta">
      <strong>{author}</strong>
      <span className="ac-dot" aria-hidden />
      <time dateTime={iso} title={formatFullDateTime(at)}>
        {formatClock(at)}
      </time>
    </span>
  );
}

/** true si hay que mostrar un separador de día antes del mensaje `index`. */
export function needsDaySeparator(
  list: Array<{ at?: number }>,
  index: number,
): boolean {
  const cur = list[index]?.at;
  if (typeof cur !== 'number') return false;
  for (let i = index - 1; i >= 0; i--) {
    const prev = list[i]?.at;
    if (typeof prev === 'number')
      return new Date(prev).toDateString() !== new Date(cur).toDateString();
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Indicador "pensando"                                                */
/* ------------------------------------------------------------------ */

const THINKING_STEPS: Record<AgentPersona, string[]> = {
  atlas: [
    'Analizando tu mensaje',
    'Consultando datos en vivo',
    'Calculando la mejor opción',
    'Preparando respuesta',
  ],
  atenea: [
    'Leyendo con atención',
    'Buscando lo mejor para ti',
    'Ordenando las ideas',
    'Casi lista',
  ],
};

const TRANSCRIBING_STEPS = [
  'Recibiendo tu audio',
  'Transcribiendo tu voz',
  'Entendiendo el mensaje',
];

type AgentThinkingProps = {
  persona: AgentPersona;
  agentTitle: string;
  mode?: 'thinking' | 'transcribing';
  /** Pasos propios de la vista (por ejemplo "Revisando tu membresía"). */
  steps?: string[];
};

/** Al cambiar de modo (audio → pensando) el contador vuelve a cero. */
export function AgentThinking(props: AgentThinkingProps) {
  return <AgentThinkingCard key={props.mode ?? 'thinking'} {...props} />;
}

function AgentThinkingCard({
  persona,
  agentTitle,
  mode = 'thinking',
  steps,
}: AgentThinkingProps) {
  const list = useMemo(
    () =>
      mode === 'transcribing'
        ? TRANSCRIBING_STEPS
        : steps?.length
          ? steps
          : THINKING_STEPS[persona],
    [mode, steps, persona],
  );
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Cambia de paso cada 2 s y se queda en el último.
  const stepIndex = Math.min(Math.floor(tick / 2), list.length - 1);
  const label =
    mode === 'transcribing'
      ? `Enviando tu audio a ${agentTitle}`
      : `${agentTitle} está pensando`;

  return (
    <div
      className="ac-thinking"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <span className="ac-orb" aria-hidden>
        <span className="ac-orb-ring" />
        <span className="ac-orb-ring" />
        <span className="ac-orb-core" />
      </span>
      <span className="ac-thinking-text">
        <span className="ac-thinking-label">{label}</span>
        <span className="ac-thinking-step" key={stepIndex}>
          {list[stepIndex]}…{tick >= 3 && <em>{tick} s</em>}
        </span>
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Onda de grabación                                                   */
/* ------------------------------------------------------------------ */

const WAVE_BARS = 31;

function resample(levels: number[], count: number): number[] {
  if (!levels.length) return Array(count).fill(0.15);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const pos = (i / (count - 1)) * (levels.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(levels.length - 1, lo + 1);
    const v = levels[lo] + (levels[hi] - levels[lo]) * (pos - lo);
    // Envolvente: más alto al centro, se apaga hacia los bordes.
    const env = 0.55 + 0.45 * Math.sin((Math.PI * i) / (count - 1));
    out.push(Math.max(0.12, Math.min(1, (v / 100) * env)));
  }
  return out;
}

function formatSeconds(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function VoiceWaveform({
  levels,
  seconds,
  processing,
}: {
  levels: number[];
  seconds: number;
  processing: boolean;
}) {
  const bars = useMemo(() => resample(levels, WAVE_BARS), [levels]);
  return (
    <div className="ac-wave-box" role="status" aria-live="polite">
      <span className="ac-rec-dot" aria-hidden />
      <span className="ac-wave-time">{formatSeconds(seconds)}</span>
      <div
        className={`ac-wave-bars ${processing ? 'processing' : ''}`}
        aria-hidden
      >
        {bars.map((lvl, i) => (
          <span
            key={i}
            style={{ ['--lvl' as string]: lvl, ['--i' as string]: i }}
          />
        ))}
      </div>
      <span className="ac-wave-hint">
        {processing ? 'Procesando…' : 'Te escucho'}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aviso "hablando"                                                    */
/* ------------------------------------------------------------------ */

export function SpeakingPill({
  agentTitle,
  onStop,
}: {
  agentTitle: string;
  onStop: () => void;
}) {
  return (
    <div className="ac-speaking fg-dark-scope" role="status" aria-live="polite">
      <span className="ac-eq" aria-hidden>
        <span />
        <span />
        <span />
        <span />
        <span />
      </span>
      <span>{agentTitle} está hablando</span>
      <button
        type="button"
        onClick={onStop}
        aria-label={`Detener la voz de ${agentTitle}`}
      >
        <FiSquare size={10} fill="currentColor" /> Detener
      </button>
    </div>
  );
}
