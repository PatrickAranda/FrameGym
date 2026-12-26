'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { AgentPersona } from '../useAtlasVoice';

/**
 * Temas del chat de los asistentes.
 * Cada agente tiene 3 temas propios. Los colores viven en agentChatThemes.css como
 * variables CSS (--ac-*), con versión para tema oscuro y claro; aquí solo está el
 * catálogo y la preferencia guardada.
 */
export interface AgentChatTheme {
  id: string;
  persona: AgentPersona;
  name: string;
  description: string;
  /** Tres colores para la muestra del selector: fondo, acento y burbuja propia. */
  swatch: [string, string, string];
}

export const AGENT_CHAT_THEMES: Record<AgentPersona, AgentChatTheme[]> = {
  atlas: [
    {
      id: 'atlas-comando',
      persona: 'atlas',
      name: 'Comando',
      description: 'Azul marino y oro, el sello de Atlas',
      swatch: ['#0b1736', '#ffc800', '#1d357c'],
    },
    {
      id: 'atlas-forja',
      persona: 'atlas',
      name: 'Forja',
      description: 'Carbón y ámbar, contraste de taller',
      swatch: ['#14110c', '#ffae00', '#ff7a1a'],
    },
    {
      id: 'atlas-glaciar',
      persona: 'atlas',
      name: 'Glaciar',
      description: 'Acero frío con destellos cian',
      swatch: ['#0a1422', '#38bdf8', '#1d357c'],
    },
  ],
  atenea: [
    {
      id: 'atenea-aurora',
      persona: 'atenea',
      name: 'Aurora',
      description: 'Rosa y oro, el sello de Atenea',
      swatch: ['#1a0d1c', '#ff8fd0', '#d9558f'],
    },
    {
      id: 'atenea-orquidea',
      persona: 'atenea',
      name: 'Orquídea',
      description: 'Violeta suave y lavanda',
      swatch: ['#150f26', '#d8a7ff', '#9b5de5'],
    },
    {
      id: 'atenea-coral',
      persona: 'atenea',
      name: 'Coral',
      description: 'Atardecer coral con detalles dorados',
      swatch: ['#1c0f0d', '#ffb38a', '#f2766b'],
    },
  ],
};

const STORAGE_PREFIX = 'framegym_chat_theme_';
const THEME_CHANGE_EVENT = 'fg-agent-chat-theme-change';
/** Respaldo en memoria por si localStorage no está disponible (modo privado). */
const memoryChoice: Partial<Record<AgentPersona, string>> = {};

function isValidTheme(persona: AgentPersona, id: string | null): id is string {
  return !!id && AGENT_CHAT_THEMES[persona].some((t) => t.id === id);
}

export function getStoredChatTheme(persona: AgentPersona): string {
  const fallback = AGENT_CHAT_THEMES[persona][0].id;
  if (typeof window === 'undefined') return fallback;
  try {
    const v = localStorage.getItem(STORAGE_PREFIX + persona);
    if (isValidTheme(persona, v)) return v;
  } catch {
    /* sin acceso a localStorage */
  }
  const mem = memoryChoice[persona] ?? null;
  return isValidTheme(persona, mem) ? mem : fallback;
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(STORAGE_PREFIX)) cb();
  };
  window.addEventListener(THEME_CHANGE_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Tema activo del chat para el agente indicado. La elección se guarda por agente,
 * así que cambiar entre Atlas y Atenea recupera el tema que cada uno tenía, y se
 * sincroniza entre los chats de tienda, rutinas y membresía (y entre pestañas).
 */
export function useAgentChatTheme(persona: AgentPersona) {
  const themeId = useSyncExternalStore(
    subscribe,
    () => getStoredChatTheme(persona),
    () => AGENT_CHAT_THEMES[persona][0].id,
  );

  const setThemeId = useCallback(
    (id: string) => {
      if (!isValidTheme(persona, id)) return;
      memoryChoice[persona] = id;
      try {
        localStorage.setItem(STORAGE_PREFIX + persona, id);
      } catch {
        /* modo privado: solo dura esta sesión */
      }
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    },
    [persona],
  );

  return { themeId, themes: AGENT_CHAT_THEMES[persona], setThemeId };
}
