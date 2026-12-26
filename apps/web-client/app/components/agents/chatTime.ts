'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

/** Marca de tiempo (ms) que se agrega a cada mensaje del chat. */
export interface Stamped {
  at?: number;
}

const LOCALE = 'es-CL';

const clockFmt = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const fullFmt = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const dayFmt = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const dayYearFmt = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** "14:32" */
export function formatClock(ts: number): string {
  return clockFmt.format(ts);
}

/** "jueves, 26 de noviembre de 2026, 14:32" (para el título al pasar el mouse) */
export function formatFullDateTime(ts: number): string {
  return fullFmt.format(ts);
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

/** "Hoy · jueves 26 de noviembre", "Ayer · …" o la fecha completa si es más antigua. */
export function formatDayLabel(ts: number, now: number = Date.now()): string {
  const diffDays = Math.round((startOfDay(now) - startOfDay(ts)) / 86_400_000);
  const day = dayFmt.format(ts).replace(',', '');
  if (diffDays === 0) return `Hoy · ${day}`;
  if (diffDays === 1) return `Ayer · ${day}`;
  if (new Date(ts).getFullYear() === new Date(now).getFullYear()) return day;
  return dayYearFmt.format(ts);
}

function stampAll<T extends Stamped>(
  list: T[],
  extra?: (m: T) => Partial<T>,
): T[] {
  let changed = false;
  const now = Date.now();
  const next = list.map((m) => {
    if (typeof m.at === 'number') return m;
    changed = true;
    return { ...m, ...(extra ? extra(m) : null), at: now };
  });
  return changed ? next : list;
}

/**
 * useState para la lista de mensajes que le pone fecha y hora a cada mensaje nuevo
 * en el momento en que entra a la lista. Así no hay que tocar cada lugar del chat
 * que agrega un mensaje.
 */
export function useStampedMessages<T extends Stamped>(
  initial: T[] | (() => T[]),
  /** Datos extra para cada mensaje nuevo (por ejemplo, qué agente lo escribió). */
  extra?: (m: T) => Partial<T>,
): [T[], Dispatch<SetStateAction<T[]>>] {
  const extraRef = useRef(extra);
  useEffect(() => {
    extraRef.current = extra;
  });

  const [messages, setRaw] = useState<T[]>(() =>
    stampAll(
      typeof initial === 'function' ? (initial as () => T[])() : initial,
      extra,
    ),
  );

  const setMessages = useCallback<Dispatch<SetStateAction<T[]>>>((action) => {
    setRaw((prev) =>
      stampAll(
        typeof action === 'function'
          ? (action as (p: T[]) => T[])(prev)
          : action,
        extraRef.current,
      ),
    );
  }, []);

  return [messages, setMessages];
}
