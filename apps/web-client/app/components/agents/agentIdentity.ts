import type { RobotHeadShape, RobotHeadState } from 'robot-heads';
import type { AgentPersona } from '../useAtlasVoice';

/**
 * Identidad visual oficial de cada asistente.
 * Es la única fuente de verdad para <RobotHead>: landing, chats y cualquier vista
 * que muestre a Atlas o Atenea deben leer de aquí (no repetir colores sueltos).
 */
export interface AgentRobotLook {
  shape: RobotHeadShape;
  /** Estado de reposo: lo que muestra la cara cuando no está haciendo nada. */
  state: RobotHeadState;
  color: string;
  trimColor: string;
  screenColor: string;
  antenna: boolean;
}

export const AGENT_ROBOT: Record<AgentPersona, AgentRobotLook> = {
  atlas: {
    shape: 'hexagon',
    state: 'searching',
    color: '#1d357c',
    trimColor: '#ffae00',
    screenColor: '#ffc800',
    antenna: false,
  },
  atenea: {
    shape: 'hexagon',
    state: 'thinking',
    color: '#d9558f',
    trimColor: '#c08911',
    screenColor: '#ff8fd0',
    antenna: false,
  },
};

/**
 * Estado que se le pasa al robot según lo que pasa en la interfaz.
 * - 'idle' y 'sleeping' se reemplazan por el estado de reposo propio del agente.
 * - Mientras procesa, cada agente usa una cara distinta a la de reposo para que
 *   el cambio se note (Atenea ya "piensa" en reposo, así que procesa "buscando").
 */
export function resolveAgentRobotState(
  persona: AgentPersona,
  uiState: RobotHeadState | 'processing',
): RobotHeadState {
  const look = AGENT_ROBOT[persona];
  if (uiState === 'idle' || uiState === 'sleeping') return look.state;
  if (uiState === 'processing')
    return persona === 'atenea' ? 'searching' : 'thinking';
  return uiState;
}

/** Props listas para esparcir en <RobotHead {...agentRobotProps('atlas')} />. */
export function agentRobotProps(persona: AgentPersona) {
  const { shape, color, trimColor, screenColor, antenna } =
    AGENT_ROBOT[persona];
  return { shape, color, trimColor, screenColor, antenna };
}

/**
 * Atlas en las vistas de admin y staff (tema "serio" casi negro).
 * Es otra apariencia a propósito: el Atlas de socio (AGENT_ROBOT.atlas) no cambia.
 */
export const ATLAS_OPS_ROBOT = {
  shape: 'hexagon',
  state: 'idle',
  color: '#3a3d44',
  trimColor: '#2a2c31',
  screenColor: '#f99406',
  antenna: false,
} as const satisfies AgentRobotLook;
