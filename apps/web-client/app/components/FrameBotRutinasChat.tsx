'use client';

import React, { useState, useRef, useEffect, Fragment } from 'react';
import {
  FiX,
  FiArrowUp,
  FiRefreshCw,
  FiMail,
  FiDownload,
  FiPlus,
  FiEye,
  FiStar,
  FiBookOpen,
  FiZap,
  FiBarChart2,
  FiCheckCircle,
  FiAlertCircle,
  FiClock,
  FiMaximize2,
  FiMinimize2,
  FiLayers,
  FiActivity,
  FiList,
  FiFileText,
  FiMic,
  FiMicOff,
  FiVolume1,
  FiVolume2,
  FiVolumeX,
  FiSettings,
  FiCheck,
} from 'react-icons/fi';
import { RobotHead } from 'robot-heads';
import {
  agentRobotProps,
  resolveAgentRobotState,
} from './agents/agentIdentity';
import { useAgentChatTheme } from './agents/chatThemes';
import { useStampedMessages } from './agents/chatTime';
import {
  AgentThinking,
  ChatDaySeparator,
  ChatMessageMeta,
  ChatThemePicker,
  SpeakingPill,
  VoiceWaveform,
  needsDaySeparator,
} from './agents/AgentChatParts';
import { auth } from '@/lib/firebase';
import {
  useAtlasVoice,
  AgentPersona,
  AGENT_STORAGE_KEY,
  AGENT_CHANGE_EVENT,
  getStoredAgentPersona,
  saveStoredAgentPersona,
} from './useAtlasVoice';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const ATLAS_PYTHON_URL =
  process.env.NEXT_PUBLIC_ATLAS_URL || 'http://localhost:8000';

type RobotGestureState =
  | 'idle'
  | 'thinking'
  | 'searching'
  | 'listening'
  | 'speaking'
  | 'working'
  | 'happy'
  | 'error'
  | 'sleeping';

export interface BotRoutineItem {
  id: string;
  nombre: string;
  descripcion?: string;
  ejerciciosCount: number;
  sourceCollection: 'rutinas' | 'rutinas_recomendadas';
}

export interface BotExerciseItem {
  id: string;
  nombre: string;
  descripcion: string;
  instrucciones?: string | string[];
  equipamiento: string;
  grupoMuscular: string;
  mediaUrl: string;
}

export interface BotMuscleGroupChip {
  key: string;
  label: string;
  count: number;
  queryText: string;
}

export interface BotSplitOptionChip {
  key: string;
  label: string;
  days: string;
  queryText: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  /** Fecha y hora en que entró el mensaje (ms). */
  at?: number;
  /** Agente que escribió el mensaje (para la firma bajo la burbuja). */
  agent?: AgentPersona;
  routines?: BotRoutineItem[];
  exercises?: BotExerciseItem[];
  muscleGroups?: BotMuscleGroupChip[];
  splitOptions?: BotSplitOptionChip[];
}

interface FrameBotRutinasProps {
  userName?: string;
  shape?: 'rectangle' | 'square' | 'circle' | 'hexagon';
  onRoutineSaved?: () => void;
  onAddExercise?: (ex: BotExerciseItem) => void;
  onViewExercise?: (ex: BotExerciseItem) => void;
}

interface RoutineQuickQuery {
  id: string;
  icon: 'admin_routines' | 'my_pdf' | 'wikimuscle' | 'splits' | 'volume';
  label: string;
  text: string;
}

const AUTOMATED_QUERIES: RoutineQuickQuery[] = [
  {
    id: 'admin_routines',
    icon: 'admin_routines',
    label: 'Rutinas Admin (Guardar / PDF)',
    text: 'Muéstrame únicamente las rutinas recomendadas del administrador',
  },
  {
    id: 'my_pdf',
    icon: 'my_pdf',
    label: 'Enviar Mis Rutinas al Correo',
    text: 'Quiero ver mis rutinas creadas para enviarlas por correo en formato PDF',
  },
  {
    id: 'wikimuscle',
    icon: 'wikimuscle',
    label: 'Buscar en WikiMuscle',
    text: 'Muéstrame los grupos musculares de la biblioteca virtual WikiMuscle',
  },
  {
    id: 'splits',
    icon: 'splits',
    label: 'Splits: PPL, Arnold, Híbridos',
    text: '¿Qué splits existen en el catálogo y cuáles son sus diferencias?',
  },
  {
    id: 'volume',
    icon: 'volume',
    label: 'Frecuencia y Volumen',
    text: 'Explícame qué frecuencia de entrenamiento, volumen semanal y tipos de series me recomiendas.',
  },
];

function buildInitialRoutinesGreeting(
  persona: AgentPersona,
  firstName: string,
): string {
  if (persona === 'atenea') {
    return `¡Hola, **${firstName}**! Soy **Atenea**, tu compañera de entrenamiento para **Rutinas y WikiMuscle**.\n\nDime qué vamos a romper hoy: puedo **armarte rutinas nuevas**, **ajustar o borrar las que ya tienes**, o buscarte los mejores ejercicios en **WikiMuscle**:`;
  }
  return `Sistemas en línea, **${firstName}**. Soy **Atlas**, tu asistente táctico de **Rutinas y WikiMuscle**.\n\nPuedo **crear rutinas nuevas por ti**, **editar o eliminar las que ya tienes**, o buscar ejercicios en **WikiMuscle**:`;
}

function parseExerciseDetails(
  rawDesc?: string,
  rawInst?: string | string[],
): { descriptionPart: string; stepsList: string[] } {
  const text = (rawDesc || '').trim();
  let descriptionPart = text;
  let stepsList: string[] = [];

  if (Array.isArray(rawInst) && rawInst.length > 0) {
    stepsList = rawInst.map((s) => String(s).trim()).filter(Boolean);
  } else if (typeof rawInst === 'string' && rawInst.trim().length > 0) {
    stepsList = rawInst
      .split(/(?:\r?\n|\s*(?=\d+[\.\)]\s*))/)
      .map((s) => s.replace(/^\d+[\.\)]\s*/, '').trim())
      .filter(Boolean);
  }

  const matchFirstStep = text.match(/(?:^|\s)1[\.\)]\s*/);
  if (matchFirstStep && matchFirstStep.index !== undefined) {
    const splitIndex = matchFirstStep.index;
    const beforeSteps = text.slice(0, splitIndex).trim();
    const stepsRaw = text.slice(splitIndex).trim();

    if (beforeSteps) {
      descriptionPart = beforeSteps;
    }

    const extracted = stepsRaw
      .split(/\s*(?=\d+[\.\)]\s*)/)
      .map((s) => s.replace(/^\d+[\.\)]\s*/, '').trim())
      .filter(Boolean);

    if (extracted.length > 0) {
      stepsList = extracted;
    }
  }

  if (!descriptionPart) {
    descriptionPart =
      'Ejercicio biomecánico enfocado en el desarrollo de fuerza e hipertrofia muscular controlada.';
  }

  if (stepsList.length === 0) {
    stepsList = [
      'Ajusta la carga adecuada y adopta una postura estable antes de iniciar la serie.',
      'Ejecuta la fase concéntrica con control explosivo manteniendo la alineación articular.',
      'Desciende de forma controlada durante 2 segundos (fase excéntrica) hasta completar el rango de movimiento.',
    ];
  }

  return { descriptionPart, stepsList };
}

export default function FrameBotRutinasChat({
  userName,
  shape,
  onRoutineSaved,
  onAddExercise,
}: FrameBotRutinasProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTriggerHovered, setIsTriggerHovered] = useState(false);
  const [isHeaderHovered, setIsHeaderHovered] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [previewExercise, setPreviewExercise] =
    useState<BotExerciseItem | null>(null);

  // Selector de perfil persistente (Atlas / Atenea) + popover de volumen
  const [selectedAgent, setSelectedAgent] = useState<AgentPersona>('atlas');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isVolumeOpen, setIsVolumeOpen] = useState(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

  const [isWorkingRoutine, setIsWorkingRoutine] = useState(false);
  const [isSearchingWiki, setIsSearchingWiki] = useState(false);
  const [isHappyMoment, setIsHappyMoment] = useState(false);
  const workingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const happyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendMessageRef = useRef<(text: string) => void>(() => {});

  const {
    isListeningVoice,
    isTranscribingAudio,
    audioLevels,
    recordingSeconds,
    voiceEnabled,
    volume,
    isSpeaking,
    toggleVoiceDictation,
    stopVoiceDictation,
    toggleVoiceOutput,
    setVoiceVolume,
    speakAtlasText,
    stopAtlasSpeech,
  } = useAtlasVoice({
    agentPersona: selectedAgent,
    onFinalTranscriptReady: (finalText) => {
      sendMessageRef.current(finalText);
    },
  });

  const [realFirstName, setRealFirstName] = useState('Patrick');

  // Agente que firma los mensajes nuevos del bot (se actualiza al cambiar de perfil)
  const stampAgentRef = useRef<AgentPersona>(selectedAgent);
  /** Cambia el agente activo y actualiza al instante quién firma los mensajes. */
  const selectAgent = (persona: AgentPersona) => {
    stampAgentRef.current = persona;
    setSelectedAgent(persona);
  };
  const stampMessage = (m: ChatMessage): Partial<ChatMessage> =>
    m.role === 'model' && !m.agent ? { agent: stampAgentRef.current } : {};

  const [messages, setMessages] = useStampedMessages<ChatMessage>(
    [
      {
        role: 'model',
        text: buildInitialRoutinesGreeting('atlas', 'Patrick'),
      },
    ],
    stampMessage,
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Tema visual del chat (3 por agente, colores en agents/agentChatThemes.css)
  const {
    themeId: chatThemeId,
    themes: chatThemes,
    setThemeId: setChatThemeId,
  } = useAgentChatTheme(selectedAgent);
  const robotLook = agentRobotProps(selectedAgent);
  const robotShape = shape ?? robotLook.shape;

  // Paleta dinámica según el tema activo
  const isAtenea = selectedAgent === 'atenea';
  const agentUpper = isAtenea ? 'ATENEA' : 'ATLAS';
  const agentTitle = isAtenea ? 'Atenea' : 'Atlas';
  const accentColor = 'var(--ac-accent)';
  // Versión para texto/iconos: se oscurece en tema claro para mantener contraste
  const accentText = 'var(--ac-accent-text)';
  const accentStrong = 'var(--ac-accent-strong)';
  const borderAccentRgba = 'var(--ac-border)';
  const headerBorderRgba = 'var(--ac-header-border)';

  const effectiveVolume = voiceEnabled ? volume : 0;
  const volumePercent = Math.round(effectiveVolume * 100);
  const canSendMessage =
    !loading &&
    !isListeningVoice &&
    !isTranscribingAudio &&
    input.trim().length > 0;

  const triggerWorkingGesture = (durationMs = 1500) => {
    if (workingTimerRef.current) clearTimeout(workingTimerRef.current);
    setIsWorkingRoutine(true);
    workingTimerRef.current = setTimeout(() => {
      setIsWorkingRoutine(false);
    }, durationMs);
  };

  const triggerSearchingGesture = (durationMs = 1200) => {
    if (searchingTimerRef.current) clearTimeout(searchingTimerRef.current);
    setIsSearchingWiki(true);
    searchingTimerRef.current = setTimeout(() => {
      setIsSearchingWiki(false);
    }, durationMs);
  };

  const triggerHappyGesture = (durationMs = 2400) => {
    if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    setIsHappyMoment(true);
    happyTimerRef.current = setTimeout(() => {
      setIsHappyMoment(false);
    }, durationMs);
  };

  // Cargar agente guardado en localStorage y mantener sincronización entre páginas/pestañas
  useEffect(() => {
    selectAgent(getStoredAgentPersona());

    const handlePersonaEvent = (e: Event) => {
      const customEv = e as CustomEvent<AgentPersona>;
      if (customEv.detail === 'atlas' || customEv.detail === 'atenea') {
        selectAgent(customEv.detail);
      }
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === AGENT_STORAGE_KEY) {
        selectAgent(e.newValue === 'atenea' ? 'atenea' : 'atlas');
      }
    };

    window.addEventListener(AGENT_CHANGE_EVENT, handlePersonaEvent);
    window.addEventListener('storage', handleStorageEvent);
    return () => {
      window.removeEventListener(AGENT_CHANGE_EVENT, handlePersonaEvent);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(e.target as Node)
      ) {
        setIsSettingsOpen(false);
        setIsVolumeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (workingTimerRef.current) clearTimeout(workingTimerRef.current);
      if (searchingTimerRef.current) clearTimeout(searchingTimerRef.current);
      if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const resolveRealFirstName = async () => {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser) return;
        const token = await currentUser.getIdToken();
        const res = await apiFetch(`${API_URL}/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const prof = await res.json();
          const rawNombre = String(
            prof?.nombre || prof?.profile?.nombre || '',
          ).trim();
          if (rawNombre && isMounted) {
            const firstOnly = rawNombre.split(/\s+/)[0];
            setRealFirstName(firstOnly);
          }
        }
      } catch {}
    };

    resolveRealFirstName();
    const unsub = auth.onAuthStateChanged((u) => {
      if (u) resolveRealFirstName();
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, [userName]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'model') {
        return [
          {
            role: 'model',
            text: buildInitialRoutinesGreeting(selectedAgent, realFirstName),
          },
        ];
      }
      return prev;
    });
  }, [selectedAgent, realFirstName, setMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const handleSelectAgentPersona = (newPersona: AgentPersona) => {
    setIsSettingsOpen(false);
    if (newPersona === selectedAgent) return;

    stopVoiceDictation();
    stopAtlasSpeech();
    selectAgent(newPersona);
    saveStoredAgentPersona(newPersona);
    triggerHappyGesture(2200);

    const switchMsg =
      newPersona === 'atenea'
        ? `¡Hola, **${realFirstName}**! Soy **Atenea** y ya tomé el mando de tus **Rutinas y WikiMuscle**. ¿Qué músculo entrenamos hoy o qué rutina armamos juntos?`
        : `Sistemas tácticos restablecidos, **${realFirstName}**. Soy **Atlas**, nuevamente al mando de tus **Rutinas y WikiMuscle**. ¿En qué entrenamiento trabajamos?`;

    setMessages((prev) => {
      if (prev.length <= 1) {
        return [
          {
            role: 'model',
            text: buildInitialRoutinesGreeting(newPersona, realFirstName),
          },
        ];
      }
      return [...prev, { role: 'model', text: switchMsg }];
    });

    speakAtlasText(switchMsg, { persona: newPersona });
  };

  const renderQueryIcon = (iconType: RoutineQuickQuery['icon']) => {
    switch (iconType) {
      case 'admin_routines':
        return <FiStar size={13} />;
      case 'my_pdf':
        return <FiMail size={13} />;
      case 'wikimuscle':
        return <FiBookOpen size={13} />;
      case 'splits':
        return <FiZap size={13} />;
      case 'volume':
        return <FiBarChart2 size={13} />;
    }
  };

  const renderVolumeIcon = () => {
    if (!voiceEnabled || effectiveVolume <= 0) return <FiVolumeX size={15} />;
    if (effectiveVolume < 0.5) return <FiVolume1 size={15} />;
    return <FiVolume2 size={15} />;
  };

  const triggerRobotState: RobotGestureState = isTriggerHovered
    ? 'happy'
    : 'sleeping';

  const headerRobotState: RobotGestureState = hasError
    ? 'error'
    : isWorkingRoutine
      ? 'working'
      : loading || isTranscribingAudio
        ? 'thinking'
        : isSearchingWiki || Boolean(previewExercise)
          ? 'searching'
          : isListeningVoice
            ? 'listening'
            : isSpeaking
              ? 'speaking'
              : input.trim().length > 0
                ? 'listening'
                : isHappyMoment || isHeaderHovered
                  ? 'happy'
                  : 'idle';

  const sendMessage = async (textToSend: string) => {
    const cleanText = textToSend.trim();
    if (!cleanText || loading) return;

    stopVoiceDictation();
    stopAtlasSpeech();

    const updatedMessages: ChatMessage[] = [
      ...messages,
      { role: 'user', text: cleanText },
    ];
    setMessages(updatedMessages);
    setInput('');
    setHasError(false);
    setLoading(true);

    try {
      const token = await auth.currentUser?.getIdToken();
      const historyPayload = updatedMessages
        .slice(-7, -1)
        .map((m) => ({ role: m.role, text: m.text }));

      const reqHeaders: { [key: string]: string } = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const reqBody = JSON.stringify({
        actionType: 'chat',
        message: cleanText,
        userName: realFirstName,
        userId: auth.currentUser?.uid || '',
        history: historyPayload,
        agentPersona: selectedAgent,
      });

      let res = await apiFetch(`${ATLAS_PYTHON_URL}/rutinas/framebot`, {
        method: 'POST',
        headers: reqHeaders,
        body: reqBody,
      }).catch(() => null);

      if (!res || !res.ok) {
        res = await apiFetch(`${API_URL}/rutinas/framebot`, {
          method: 'POST',
          headers: reqHeaders,
          body: reqBody,
        });
      }

      if (!res.ok) throw new Error('Error en respuesta del servidor');

      const data = await res.json();
      const rawReply = String(
        data.reply || 'Aquí tienes la información de entrenamiento FrameGym.',
      ).replace(/FrameBot/gi, agentTitle);

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: rawReply,
          routines: data.routines,
          exercises: data.exercises,
          muscleGroups: data.muscleGroups,
          splitOptions: data.splitOptions,
        },
      ]);

      if (data.refreshMyRutinas) {
        triggerWorkingGesture(1100);
        setTimeout(() => triggerHappyGesture(2400), 1100);
        if (onRoutineSaved) {
          onRoutineSaved();
        }
      }

      speakAtlasText(rawReply, {
        persona: selectedAgent,
        audioBase64: data.audioBase64,
        remainingSpeechText: data.remainingSpeechText,
      });
    } catch {
      setHasError(true);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: `Error de conexión con el servidor de ${agentTitle}. Verifica que el servicio esté corriendo en el puerto 8000 o 3000.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  sendMessageRef.current = sendMessage;

  const handleRoutineAction = async (
    actionType: 'save_reco_to_my_rutinas' | 'send_pdf_email',
    routine: BotRoutineItem,
  ) => {
    if (loading || isWorkingRoutine) return;
    setHasError(false);
    setIsWorkingRoutine(true);
    setLoading(true);

    try {
      const token = await auth.currentUser?.getIdToken();
      const reqHeaders: { [key: string]: string } = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const reqBody = JSON.stringify({
        actionType,
        targetId: routine.id,
        sourceCollection: routine.sourceCollection,
        userName: realFirstName,
        agentPersona: selectedAgent,
      });

      let res = await apiFetch(`${ATLAS_PYTHON_URL}/rutinas/framebot`, {
        method: 'POST',
        headers: reqHeaders,
        body: reqBody,
      }).catch(() => null);

      if (!res || !res.ok) {
        res = await apiFetch(`${API_URL}/rutinas/framebot`, {
          method: 'POST',
          headers: reqHeaders,
          body: reqBody,
        });
      }

      if (!res.ok) throw new Error('No se pudo procesar la acción');

      const data = await res.json();
      const rawReply = String(
        data.reply || 'Acción realizada correctamente.',
      ).replace(/FrameBot/gi, agentTitle);

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: rawReply,
        },
      ]);

      triggerHappyGesture(2800);
      speakAtlasText(rawReply, {
        persona: selectedAgent,
        audioBase64: data.audioBase64,
        remainingSpeechText: data.remainingSpeechText,
      });

      if (data.refreshMyRutinas && onRoutineSaved) {
        onRoutineSaved();
      }
    } catch {
      setHasError(true);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: 'No se pudo procesar la solicitud en este momento.',
        },
      ]);
    } finally {
      setIsWorkingRoutine(false);
      setLoading(false);
    }
  };

  const resetChat = () => {
    stopVoiceDictation();
    stopAtlasSpeech();
    setHasError(false);
    triggerHappyGesture(2200);
    const resetMsg = isAtenea
      ? `¡Empezamos fresquitos, **${realFirstName}**! Soy **Atenea** y estoy lista para armar, pulir o buscar tus mejores rutinas. ¿Qué hacemos hoy?`
      : `Historial reiniciado, **${realFirstName}**. Todos los sistemas de **Atlas** están listos para crear, editar o eliminar tus rutinas. ¿En qué trabajamos ahora?`;
    setMessages([
      {
        role: 'model',
        text: resetMsg,
      },
    ]);
    speakAtlasText(resetMsg, { persona: selectedAgent });
  };

  const formatBotText = (text: string) => {
    return text.split('\n').map((line, i) => {
      const parts = line.split(/(\*\*.*?\*\*)/g);
      return (
        <p key={i} style={{ margin: '0 0 7px 0', lineHeight: 1.55 }}>
          {parts.map((part, j) =>
            part.startsWith('**') && part.endsWith('**') ? (
              <strong key={j} style={{ color: accentText }}>
                {part.slice(2, -2)}
              </strong>
            ) : (
              part
            ),
          )}
        </p>
      );
    });
  };

  const parsedPreview = previewExercise
    ? parseExerciseDetails(
        previewExercise.descripcion,
        previewExercise.instrucciones,
      )
    : null;

  return (
    <div
      className="fg-agent-chat"
      data-chat-theme={chatThemeId}
      data-agent={selectedAgent}
      style={{ display: 'contents' }}
    >
      <style>{`
        .atlas-rutinas-trigger {
          position: fixed;
          bottom: 30px;
          right: 34px;
          width: 76px;
          height: 76px;
          padding: 0;
          background: transparent;
          border: none;
          outline: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          overflow: visible;
          filter: drop-shadow(0 10px 20px var(--fgt-shadow-0-0-0-065));
          transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), filter 0.28s ease;
        }
        .atlas-rutinas-trigger:hover {
          transform: translateY(-5px) scale(1.08);
          filter: drop-shadow(0 14px 26px var(--fgt-shadow-0-0-0-08));
        }

        /* AURA RESPIRATORIA Y ANILLO DE PULSO EN ESTADO INACTIVO */
        .atlas-trigger-aura {
          position: absolute;
          inset: -12px;
          border-radius: 50%;
          pointer-events: none;
          z-index: 0;
          background: ${'var(--ac-aura)'};
          filter: blur(8px);
          animation: atlasAuraBreathe 3.2s ease-in-out infinite;
          transition: opacity 0.25s ease, transform 0.25s ease;
        }
        .atlas-rutinas-trigger:hover .atlas-trigger-aura {
          opacity: 1;
          filter: blur(11px);
        }

        .atlas-trigger-ring {
          position: absolute;
          inset: -2px;
          border-radius: 50%;
          pointer-events: none;
          z-index: 0;
          border: 1.5px solid ${'color-mix(in srgb, var(--ac-accent) 50%, transparent)'};
          animation: atlasAuraRipple 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }

        @keyframes atlasAuraBreathe {
          0%, 100% {
            transform: scale(0.92);
            opacity: 0.58;
          }
          50% {
            transform: scale(1.14);
            opacity: 0.95;
          }
        }

        @keyframes atlasAuraRipple {
          0% {
            transform: scale(0.82);
            opacity: 0.65;
          }
          75%, 100% {
            transform: scale(1.48);
            opacity: 0;
          }
        }

        .atlas-mic-btn {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.2s ease;
        }
        .atlas-mic-btn.listening {
          background: #ef4444;
          color: var(--fg-text);
          border: none;
          box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7);
          animation: micPulse 1.4s infinite;
        }
        @keyframes micPulse {
          0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.65); }
          70% { box-shadow: 0 0 0 11px rgba(239, 68, 68, 0); }
          100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
        }

        /* BOTÓN DE ENVÍO MINIMALISTA */
        .atlas-send-btn {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          background: var(--fgt-bg-255-255-255-004);
          border: 1px solid var(--fgt-border-255-255-255-01);
          color: var(--fg-text-dim);
          cursor: default;
          transition: all 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .atlas-send-btn.ready {
          background: ${'var(--ac-send-ready-bg)'};
          border: 1px solid ${accentColor};
          color: ${accentColor};
          cursor: pointer;
          box-shadow: 0 0 14px ${'color-mix(in srgb, var(--ac-accent) 24%, transparent)'};
        }
        .atlas-send-btn.ready:hover {
          background: ${accentStrong};
          color: ${'var(--ac-on-strong)'};
          transform: translateY(-1px) scale(1.05);
          box-shadow: 0 6px 18px ${'color-mix(in srgb, var(--ac-accent) 38%, transparent)'};
        }
        .atlas-send-btn.ready:active {
          transform: scale(0.96);
        }

        .atlas-header-robot-free {
          display: flex;
          align-items: center;
          justify-content: center;
          background: transparent;
          border: none;
          overflow: visible;
          flex-shrink: 0;
          filter: drop-shadow(0 4px 10px ${'color-mix(in srgb, var(--ac-tone) 35%, transparent)'});
        }

        .atlas-rutinas-window {
          position: fixed;
          bottom: 30px;
          right: 34px;
          width: 550px;
          max-width: calc(100vw - 32px);
          height: 700px;
          max-height: calc(100vh - 90px);
          background: var(--ac-window-bg);
          border-radius: 24px;
          border: 1px solid ${borderAccentRgba};
          box-shadow: 0 30px 80px var(--fgt-shadow-0-0-0-092),
                      0 0 0 1px ${'color-mix(in srgb, var(--ac-accent) 18%, transparent)'},
                      0 0 40px ${'color-mix(in srgb, var(--ac-tone) 22%, transparent)'};
          display: flex;
          flex-direction: column;
          overflow: hidden;
          z-index: 2500;
          backdrop-filter: blur(16px);
          animation: atlasWindowIn 0.24s cubic-bezier(0.16, 1, 0.3, 1);
          transition: width 0.25s ease, height 0.25s ease, border-color 0.25s ease;
        }

        .atlas-rutinas-window.expanded {
          width: 720px;
          height: 780px;
        }

        @keyframes atlasWindowIn {
          from {
            opacity: 0;
            transform: translateY(20px) scale(0.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        /* CONTROL DE VOLUMEN CON SLIDER INTEGRADO */
        .atlas-volume-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }

        .atlas-volume-popover {
          position: absolute;
          top: 40px;
          right: -46px;
          background: var(--ac-popover-bg);
          border: 1px solid ${headerBorderRgba};
          border-radius: 14px;
          padding: 9px 12px;
          box-shadow: 0 16px 36px var(--fgt-shadow-0-0-0-088);
          z-index: 3000;
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 158px;
        }

        .atlas-volume-popover::before {
          content: '';
          position: absolute;
          top: -10px;
          left: 0;
          right: 0;
          height: 10px;
        }

        .atlas-volume-slider {
          -webkit-appearance: none;
          appearance: none;
          flex: 1;
          height: 5px;
          border-radius: 999px;
          outline: none;
          cursor: pointer;
        }

        .atlas-volume-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: ${accentColor};
          border: 2px solid var(--fgt-border-070b16);
          box-shadow: 0 0 8px ${'color-mix(in srgb, var(--ac-accent) 70%, transparent)'};
          cursor: pointer;
          transition: transform 0.15s ease;
        }
        .atlas-volume-slider::-webkit-slider-thumb:hover {
          transform: scale(1.15);
        }

        .atlas-volume-slider::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: ${accentColor};
          border: 2px solid var(--fgt-border-070b16);
          cursor: pointer;
        }

        /* SELECTOR DE PERFIL DE AGENTE */
        .atlas-agent-dropdown {
          position: absolute;
          top: 42px;
          right: 0;
          width: 236px;
          background: var(--ac-popover-bg);
          border: 1px solid ${headerBorderRgba};
          border-radius: 14px;
          padding: 6px;
          box-shadow: 0 18px 40px var(--fgt-shadow-0-0-0-088);
          z-index: 3000;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .atlas-agent-option {
          background: transparent;
          border: 1px solid transparent;
          border-radius: 10px;
          padding: 8px 10px;
          color: var(--fg-text-2);
          font-size: 0.76rem;
          font-weight: 800;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: space-between;
          text-align: left;
          transition: all 0.16s ease;
        }
        .atlas-agent-option:hover {
          background: var(--fgt-bg-255-255-255-006);
        }
        .atlas-agent-option.active-atlas {
          background: rgba(255, 200, 0, 0.14);
          border-color: rgba(255, 200, 0, 0.45);
          color: #ffc800;
        }
        .atlas-agent-option.active-atenea {
          background: rgba(217, 85, 143, 0.2);
          border-color: rgba(255, 143, 208, 0.5);
          color: #ff8fd0;
        }

        .atlas-messages-scroll {
          flex: 1;
          padding: 20px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 14px;
          background: var(--ac-messages-bg);
          scrollbar-width: thin;
          scrollbar-color: ${accentColor} var(--fgt-bg-060913);
        }
        .atlas-messages-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .atlas-messages-scroll::-webkit-scrollbar-track {
          background: var(--fgt-bg-060913);
          border-radius: 999px;
          margin: 6px 0;
        }
        .atlas-messages-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, ${'var(--ac-tone)'} 0%, ${accentColor} 100%);
          border-radius: 999px;
        }

        .atlas-header-btn {
          background: var(--fgt-bg-255-255-255-006);
          border: 1px solid var(--fgt-border-255-255-255-01);
          color: var(--fg-text-soft);
          width: 34px;
          height: 34px;
          border-radius: 10px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.18s ease;
        }
        .atlas-header-btn:hover {
          background: ${'color-mix(in srgb, var(--ac-accent) 16%, transparent)'};
          border-color: ${accentColor};
          color: ${accentColor};
        }

        .atlas-query-chip {
          background: var(--ac-chip-bg);
          color: var(--ac-chip-text);
          border: 1px solid ${headerBorderRgba};
          border-radius: 999px;
          padding: 7px 13px;
          font-size: 0.74rem;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.18s ease;
        }
        .atlas-query-chip:hover:not(:disabled) {
          background: ${accentStrong};
          color: #050a18;
          border-color: ${accentColor};
          transform: translateY(-1px);
          box-shadow: 0 4px 12px ${'color-mix(in srgb, var(--ac-accent) 30%, transparent)'};
        }

        .atlas-interactive-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
          gap: 8px;
          margin-top: 12px;
        }

        .atlas-muscle-btn {
          background: var(--fgt-bg-8-13-27-09);
          border: 1px solid rgba(59, 130, 246, 0.35);
          border-radius: 10px;
          padding: 8px 10px;
          color: var(--fg-text-3);
          font-size: 0.76rem;
          font-weight: 800;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          transition: all 0.18s ease;
        }
        .atlas-muscle-btn:hover {
          border-color: ${accentColor};
          background: ${'color-mix(in srgb, var(--ac-accent) 15%, transparent)'};
          color: ${accentColor};
          transform: translateY(-1px);
        }

        .atlas-muscle-count {
          background: ${'color-mix(in srgb, var(--ac-accent) 18%, transparent)'};
          color: ${accentColor};
          font-size: 0.68rem;
          padding: 2px 6px;
          border-radius: 999px;
        }
      `}</style>

      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsTriggerHovered(false);
            setIsOpen(true);
            triggerHappyGesture(2400);
          }}
          onMouseEnter={() => setIsTriggerHovered(true)}
          onMouseLeave={() => setIsTriggerHovered(false)}
          className="atlas-rutinas-trigger"
          data-tour="agente-chat"
          title={`${agentTitle} está descansando — Haz clic para abrir`}
          aria-label={`Abrir chat de ${agentTitle}`}
        >
          <span className="atlas-trigger-aura" aria-hidden="true" />
          <span className="atlas-trigger-ring" aria-hidden="true" />
          <span
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RobotHead
              {...robotLook}
              shape={robotShape}
              state={resolveAgentRobotState(selectedAgent, triggerRobotState)}
              size={70}
              interactive={true}
            />
          </span>
        </button>
      )}

      {isOpen && (
        <div className={`atlas-rutinas-window ${isExpanded ? 'expanded' : ''}`}>
          <div
            className="fg-dark-scope fg-chat-bar ac-head"
            style={{
              background: 'var(--ac-header-bg)',
              padding: '14px 20px',
              borderBottom: `1px solid ${headerBorderRgba}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div
              className="ac-head-left"
              style={{ display: 'flex', alignItems: 'center', gap: '12px' }}
            >
              <div
                className="atlas-header-robot-free ac-head-robot"
                onMouseEnter={() => setIsHeaderHovered(true)}
                onMouseLeave={() => setIsHeaderHovered(false)}
              >
                <RobotHead
                  {...robotLook}
                  shape={robotShape}
                  state={resolveAgentRobotState(
                    selectedAgent,
                    headerRobotState,
                  )}
                  size={52}
                  interactive={true}
                />
              </div>
              <div className="ac-head-titles">
                <h3
                  style={{
                    margin: 0,
                    fontSize: '1.08rem',
                    fontWeight: 900,
                    color: 'var(--fg-text)',
                    letterSpacing: '0.8px',
                  }}
                >
                  {agentUpper}
                </h3>
                <span
                  className="ac-head-status"
                  style={{
                    fontSize: '0.74rem',
                    color: hasError
                      ? 'var(--fgt-text-f87171)'
                      : isListeningVoice
                        ? 'var(--fgt-text-f87171)'
                        : loading ||
                            isTranscribingAudio ||
                            isWorkingRoutine ||
                            isSearchingWiki
                          ? accentColor
                          : 'var(--fgt-text-34d399)',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    marginTop: '2px',
                  }}
                >
                  {hasError ? (
                    <>
                      <FiAlertCircle size={12} />
                      <span>Sin conexión con el servidor</span>
                    </>
                  ) : isListeningVoice ? (
                    <>
                      <FiMic size={12} />
                      <span>Escuchando a {realFirstName}...</span>
                    </>
                  ) : isTranscribingAudio ? (
                    <>
                      <FiClock size={12} />
                      <span>Procesando tu audio...</span>
                    </>
                  ) : isWorkingRoutine ? (
                    <>
                      <FiClock size={12} />
                      <span>Trabajando: Actualizando tus rutinas...</span>
                    </>
                  ) : loading ? (
                    <>
                      <FiClock size={12} />
                      <span>Pensando y analizando telemetría...</span>
                    </>
                  ) : isSearchingWiki || previewExercise ? (
                    <>
                      <FiClock size={12} />
                      <span>Buscando en biblioteca WikiMuscle...</span>
                    </>
                  ) : isSpeaking ? (
                    <>
                      <FiVolume2 size={12} />
                      <span>
                        {agentTitle} hablando con {realFirstName}...
                      </span>
                    </>
                  ) : input.trim().length > 0 ? (
                    <>
                      <FiCheckCircle size={12} />
                      <span>Escuchando a {realFirstName}...</span>
                    </>
                  ) : (
                    <>
                      <FiCheckCircle size={12} />
                      <span>Sistemas en línea</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: '6px',
                alignItems: 'center',
                position: 'relative',
              }}
              ref={settingsMenuRef}
              className="ac-head-actions"
            >
              {/* BOTÓN DE MUTE CON SLIDER DE VOLUMEN DESPLEGABLE */}
              <div
                className="atlas-volume-wrap"
                onMouseEnter={() => setIsVolumeOpen(true)}
                onMouseLeave={() => setIsVolumeOpen(false)}
              >
                <button
                  type="button"
                  onClick={toggleVoiceOutput}
                  title={
                    voiceEnabled && effectiveVolume > 0
                      ? `Volumen de ${agentTitle}: ${volumePercent}% (clic para silenciar)`
                      : `Voz de ${agentTitle} silenciada (clic para activar)`
                  }
                  className="atlas-header-btn"
                  style={
                    voiceEnabled && effectiveVolume > 0
                      ? {
                          color: accentText,
                          borderColor: headerBorderRgba,
                        }
                      : undefined
                  }
                >
                  {renderVolumeIcon()}
                </button>

                {isVolumeOpen && (
                  <div className="atlas-volume-popover">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={effectiveVolume}
                      onChange={(e) =>
                        setVoiceVolume(parseFloat(e.target.value))
                      }
                      aria-label={`Volumen de voz de ${agentTitle}`}
                      className="atlas-volume-slider"
                      style={{
                        background: `linear-gradient(90deg, ${accentColor} 0%, ${accentColor} ${volumePercent}%, rgba(148, 163, 184, 0.28) ${volumePercent}%, rgba(148, 163, 184, 0.28) 100%)`,
                      }}
                    />
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        color: accentText,
                        minWidth: '30px',
                        textAlign: 'right',
                      }}
                    >
                      {volumePercent}%
                    </span>
                  </div>
                )}
              </div>

              {/* BOTÓN DE CONFIGURACIÓN PARA ALTERNAR ATLAS / ATENEA */}
              <button
                type="button"
                onClick={() => {
                  setIsVolumeOpen(false);
                  setIsSettingsOpen((prev) => !prev);
                }}
                title="Cambiar perfil de agente (Atlas / Atenea)"
                className="atlas-header-btn"
                style={
                  isSettingsOpen
                    ? {
                        color: accentText,
                        borderColor: accentColor,
                      }
                    : undefined
                }
              >
                <FiSettings size={15} />
              </button>

              {isSettingsOpen && (
                <div className="atlas-agent-dropdown">
                  <span
                    style={{
                      fontSize: '0.64rem',
                      fontWeight: 900,
                      color: 'var(--fg-text-muted)',
                      padding: '4px 8px 2px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                    }}
                  >
                    Perfil de Agente
                  </span>
                  <button
                    type="button"
                    className={`atlas-agent-option ${
                      selectedAgent === 'atlas' ? 'active-atlas' : ''
                    }`}
                    onClick={() => handleSelectAgentPersona('atlas')}
                  >
                    <div>
                      <div>ATLAS</div>
                      <small
                        style={{
                          fontSize: '0.65rem',
                          color: 'var(--fg-text-muted)',
                          fontWeight: 600,
                        }}
                      >
                        Carismático • Voz Chilena
                      </small>
                    </div>
                    {selectedAgent === 'atlas' && <FiCheck size={14} />}
                  </button>
                  <button
                    type="button"
                    className={`atlas-agent-option ${
                      selectedAgent === 'atenea' ? 'active-atenea' : ''
                    }`}
                    onClick={() => handleSelectAgentPersona('atenea')}
                  >
                    <div>
                      <div>ATENEA</div>
                      <small
                        style={{
                          fontSize: '0.65rem',
                          color: 'var(--fg-text-muted)',
                          fontWeight: 600,
                        }}
                      >
                        Simpática • Voz Chilena
                      </small>
                    </div>
                    {selectedAgent === 'atenea' && <FiCheck size={14} />}
                  </button>
                  <ChatThemePicker
                    agentTitle={agentTitle}
                    themes={chatThemes}
                    themeId={chatThemeId}
                    onSelect={setChatThemeId}
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? 'Tamaño estándar' : 'Ampliar ventana'}
                className="atlas-header-btn ac-expand-btn"
              >
                {isExpanded ? (
                  <FiMinimize2 size={15} />
                ) : (
                  <FiMaximize2 size={15} />
                )}
              </button>
              <button
                type="button"
                onClick={resetChat}
                title={`Reiniciar conversación con ${agentTitle}`}
                className="atlas-header-btn"
              >
                <FiRefreshCw size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopVoiceDictation();
                  stopAtlasSpeech();
                  setIsOpen(false);
                }}
                title={`Cerrar chat de ${agentTitle} (Modo descanso)`}
                className="atlas-header-btn"
              >
                <FiX size={18} />
              </button>
            </div>
          </div>

          <div className="atlas-messages-scroll">
            {messages.map((msg, index) => {
              const isBot = msg.role === 'model';
              return (
                <Fragment key={index}>
                  {needsDaySeparator(messages, index) &&
                    typeof msg.at === 'number' && (
                      <ChatDaySeparator at={msg.at} />
                    )}
                  <div
                    className={`ac-msg-row ${isBot ? 'from-bot' : 'from-user'}`}
                  >
                    <div
                      className="ac-bubble"
                      style={{
                        background: isBot
                          ? 'var(--ac-bot-bg)'
                          : 'var(--ac-user-bg)',
                        color: isBot
                          ? 'var(--ac-bot-text)'
                          : 'var(--ac-user-text)',
                        padding: '14px 18px',
                        borderRadius: isBot
                          ? 'var(--ac-radius-bot)'
                          : 'var(--ac-radius-user)',
                        fontSize: '0.88rem',
                        fontWeight: isBot ? 500 : 700,
                        border: isBot
                          ? '1px solid var(--ac-bot-border)'
                          : 'none',
                        boxShadow: isBot
                          ? '0 6px 16px var(--ac-bot-shadow)'
                          : '0 6px 16px var(--ac-user-shadow)',
                      }}
                    >
                      {isBot ? formatBotText(msg.text) : msg.text}

                      {isBot &&
                        msg.muscleGroups &&
                        msg.muscleGroups.length > 0 && (
                          <div className="atlas-interactive-grid">
                            {msg.muscleGroups.map((mg) => (
                              <button
                                key={mg.label}
                                type="button"
                                disabled={loading}
                                onClick={() => {
                                  triggerSearchingGesture(900);
                                  sendMessage(mg.queryText);
                                }}
                                className="atlas-muscle-btn"
                              >
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  <FiActivity size={12} color={accentText} />
                                  {mg.label}
                                </span>
                                <span className="atlas-muscle-count">
                                  {mg.count}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                      {isBot &&
                        msg.splitOptions &&
                        msg.splitOptions.length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '7px',
                              marginTop: '12px',
                            }}
                          >
                            {msg.splitOptions.map((sp) => (
                              <button
                                key={sp.key}
                                type="button"
                                disabled={loading}
                                onClick={() => sendMessage(sp.queryText)}
                                className="atlas-muscle-btn"
                                style={{ padding: '9px 12px' }}
                              >
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '7px',
                                  }}
                                >
                                  <FiLayers size={13} color={accentText} />
                                  {sp.label}
                                </span>
                                <span className="atlas-muscle-count">
                                  {sp.days}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                      {isBot && msg.exercises && msg.exercises.length > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            marginTop: '12px',
                          }}
                        >
                          {msg.exercises.map((ex) => {
                            const parsedCard = parseExerciseDetails(
                              ex.descripcion,
                              ex.instrucciones,
                            );
                            return (
                              <div
                                key={ex.id}
                                style={{
                                  background: 'var(--fgt-bg-080d1b)',
                                  border: `1px solid ${headerBorderRgba}`,
                                  borderRadius: '14px',
                                  padding: '13px 15px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '6px',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '8px',
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 900,
                                      color: 'var(--fgt-text-38bdf8)',
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.5px',
                                    }}
                                  >
                                    {ex.grupoMuscular} • {ex.equipamiento}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      color: 'var(--fg-text-muted)',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {parsedCard.stepsList.length} pasos
                                  </span>
                                </div>

                                <div
                                  style={{
                                    fontWeight: 900,
                                    color: accentText,
                                    fontSize: '0.92rem',
                                  }}
                                >
                                  {ex.nombre}
                                </div>

                                <p
                                  style={{
                                    margin: '0 0 6px 0',
                                    fontSize: '0.78rem',
                                    color: 'var(--fg-text-soft)',
                                    lineHeight: 1.45,
                                  }}
                                >
                                  {parsedCard.descriptionPart.length > 130
                                    ? `${parsedCard.descriptionPart.slice(0, 130)}...`
                                    : parsedCard.descriptionPart}
                                </p>

                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                  }}
                                >
                                  {onAddExercise && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        triggerWorkingGesture(1200);
                                        setTimeout(
                                          () => triggerHappyGesture(2200),
                                          1200,
                                        );
                                        onAddExercise(ex);
                                      }}
                                      style={{
                                        background: accentStrong,
                                        color: '#050a18',
                                        border: 'none',
                                        borderRadius: '50px',
                                        padding: '6px 12px',
                                        fontSize: '0.73rem',
                                        fontWeight: 900,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                      }}
                                    >
                                      <FiPlus size={13} /> Añadir a Rutina
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerSearchingGesture(1400);
                                      setPreviewExercise(ex);
                                    }}
                                    style={{
                                      background:
                                        'var(--fgt-bg-255-255-255-008)',
                                      color: 'var(--fgt-text-f1f5f9)',
                                      border:
                                        '1px solid var(--fgt-border-255-255-255-02)',
                                      borderRadius: '50px',
                                      padding: '6px 12px',
                                      fontSize: '0.73rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                    }}
                                  >
                                    <FiEye size={13} /> Ver Ficha e
                                    Instrucciones
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {isBot && msg.routines && msg.routines.length > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            marginTop: '12px',
                          }}
                        >
                          {msg.routines.map((rt) => {
                            const isReco =
                              rt.sourceCollection === 'rutinas_recomendadas';
                            return (
                              <div
                                key={`${rt.sourceCollection}-${rt.id}`}
                                style={{
                                  background: 'var(--fgt-bg-080d1b)',
                                  border: `1px solid ${headerBorderRgba}`,
                                  borderRadius: '14px',
                                  padding: '12px 14px',
                                }}
                              >
                                <div
                                  style={{
                                    fontWeight: 900,
                                    color: accentText,
                                    fontSize: '0.88rem',
                                  }}
                                >
                                  {rt.nombre}
                                </div>
                                <div
                                  style={{
                                    fontSize: '0.74rem',
                                    color: 'var(--fg-text-muted)',
                                    marginBottom: '10px',
                                  }}
                                >
                                  {rt.ejerciciosCount} ejercicios •{' '}
                                  {isReco
                                    ? 'Recomendada por Admin'
                                    : 'Tu Rutina'}
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                  }}
                                >
                                  {isReco && (
                                    <button
                                      type="button"
                                      disabled={loading}
                                      onClick={() =>
                                        handleRoutineAction(
                                          'save_reco_to_my_rutinas',
                                          rt,
                                        )
                                      }
                                      style={{
                                        background: accentStrong,
                                        color: '#050a18',
                                        border: 'none',
                                        borderRadius: '50px',
                                        padding: '6px 12px',
                                        fontSize: '0.73rem',
                                        fontWeight: 900,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                      }}
                                    >
                                      <FiDownload size={13} /> Guardar en
                                      Rutinas para Editar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() =>
                                      handleRoutineAction('send_pdf_email', rt)
                                    }
                                    style={{
                                      background:
                                        'color-mix(in srgb, var(--ac-accent) 14%, transparent)',
                                      color: accentText,
                                      border: `1px solid ${headerBorderRgba}`,
                                      borderRadius: '50px',
                                      padding: '6px 12px',
                                      fontSize: '0.73rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                    }}
                                  >
                                    <FiMail size={13} /> Enviar PDF al Correo
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <ChatMessageMeta
                      at={msg.at}
                      author={
                        isBot
                          ? msg.agent === 'atenea'
                            ? 'Atenea'
                            : msg.agent === 'atlas'
                              ? 'Atlas'
                              : agentTitle
                          : 'Tú'
                      }
                    />
                  </div>
                </Fragment>
              );
            })}

            {(loading || isTranscribingAudio) && (
              <AgentThinking
                persona={selectedAgent}
                agentTitle={agentTitle}
                mode={isTranscribingAudio ? 'transcribing' : 'thinking'}
              />
            )}
            {isSpeaking && !loading && !isTranscribingAudio && (
              <SpeakingPill agentTitle={agentTitle} onStop={stopAtlasSpeech} />
            )}
            <div ref={messagesEndRef} />
          </div>

          <div
            className="ac-chips"
            style={{
              padding: '12px 16px',
              background: 'var(--ac-chips-bg)',
              borderTop: '1px solid var(--ac-chips-border)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '7px',
            }}
          >
            {AUTOMATED_QUERIES.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => sendMessage(q.text)}
                disabled={loading}
                className="atlas-query-chip"
              >
                {renderQueryIcon(q.icon)}
                <span>{q.label}</span>
              </button>
            ))}
          </div>

          {/* BARRA INFERIOR CON ANIMACIÓN DE ONDAS MINIMALISTA Y BOTÓN DE ENVÍO REFINADO */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="ac-composer"
            style={{
              padding: '14px 16px',
              background: 'var(--ac-input-bar-bg)',
              borderTop: '1px solid var(--ac-input-bar-border)',
              display: 'flex',
              gap: '8px',
              alignItems: 'center',
            }}
          >
            {isListeningVoice || isTranscribingAudio ? (
              <VoiceWaveform
                levels={audioLevels}
                seconds={recordingSeconds}
                processing={isTranscribingAudio}
              />
            ) : (
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="fg-chat-input"
                placeholder={`Escribe o presiona el micrófono para hablar con ${agentTitle}, ${realFirstName}...`}
                style={{
                  flex: 1,
                  background: 'var(--ac-input-bg)',
                  border: '1px solid var(--ac-input-border)',
                  borderRadius: '50px',
                  padding: '11px 18px',
                  color: 'var(--ac-input-text)',
                  fontSize: '0.86rem',
                  outline: 'none',
                }}
              />
            )}

            <button
              type="button"
              onClick={toggleVoiceDictation}
              disabled={loading || isTranscribingAudio}
              className={`atlas-mic-btn ${isListeningVoice ? 'listening' : ''}`}
              title={
                isListeningVoice
                  ? 'Detener y enviar audio ahora'
                  : `Mandar comando de voz a ${agentTitle}`
              }
              style={
                !isListeningVoice
                  ? {
                      background:
                        'color-mix(in srgb, var(--ac-tone) 16%, transparent)',
                      color: accentText,
                      border: `1px solid ${headerBorderRgba}`,
                    }
                  : undefined
              }
            >
              {isListeningVoice ? <FiMicOff size={17} /> : <FiMic size={17} />}
            </button>
            <button
              type="submit"
              disabled={!canSendMessage}
              className={`atlas-send-btn ${canSendMessage ? 'ready' : ''}`}
              title="Enviar mensaje"
              aria-label="Enviar mensaje"
            >
              <FiArrowUp size={18} strokeWidth={2.5} />
            </button>
          </form>
        </div>
      )}

      {previewExercise && parsedPreview && (
        <div
          onClick={() => setPreviewExercise(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--fgt-bg-3-7-18-086)',
            backdropFilter: 'blur(8px)',
            zIndex: 3500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background:
                'linear-gradient(180deg, var(--fgt-bg-0f172a) 0%, var(--fgt-bg-070b16) 100%)',
              border: `1px solid ${headerBorderRgba}`,
              borderRadius: '22px',
              maxWidth: '540px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '24px',
              color: 'var(--fg-text)',
              boxShadow: '0 30px 70px var(--fgt-shadow-0-0-0-09)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                borderBottom: '1px solid var(--fgt-border-255-255-255-008)',
                paddingBottom: '14px',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '6px',
                  }}
                >
                  <span
                    style={{
                      background:
                        'color-mix(in srgb, var(--ac-accent) 16%, transparent)',
                      border: `1px solid ${headerBorderRgba}`,
                      color: accentText,
                      fontSize: '0.68rem',
                      fontWeight: 900,
                      padding: '3px 9px',
                      borderRadius: '999px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                    }}
                  >
                    {previewExercise.grupoMuscular}
                  </span>
                  <span
                    style={{
                      background: 'rgba(56, 189, 248, 0.14)',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      color: 'var(--fgt-text-38bdf8)',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: '999px',
                      textTransform: 'uppercase',
                    }}
                  >
                    {previewExercise.equipamiento}
                  </span>
                </div>
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    color: 'var(--fg-text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.8px',
                  }}
                >
                  NOMBRE DEL EJERCICIO
                </span>
                <h3
                  style={{
                    margin: '2px 0 0 0',
                    fontSize: '1.3rem',
                    fontWeight: 900,
                    color: 'var(--fg-text)',
                  }}
                >
                  {previewExercise.nombre}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setPreviewExercise(null)}
                className="atlas-header-btn"
              >
                <FiX size={18} />
              </button>
            </div>

            {previewExercise.mediaUrl && (
              <div
                style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  padding: '14px',
                  display: 'flex',
                  justifyContent: 'center',
                  border: `2px solid ${'color-mix(in srgb, var(--ac-accent) 25%, transparent)'}`,
                }}
              >
                <img
                  src={previewExercise.mediaUrl}
                  alt={previewExercise.nombre}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '210px',
                    objectFit: 'contain',
                  }}
                />
              </div>
            )}

            <div
              style={{
                background: 'var(--fgt-bg-080d1b)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '14px',
                padding: '14px 16px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontSize: '0.73rem',
                  fontWeight: 900,
                  color: accentText,
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                  marginBottom: '6px',
                }}
              >
                <FiFileText size={14} />
                <span>DESCRIPCIÓN</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.86rem',
                  color: 'var(--fg-text-2)',
                  lineHeight: 1.55,
                }}
              >
                {parsedPreview.descriptionPart}
              </p>
            </div>

            <div
              style={{
                background: 'var(--fgt-bg-080d1b)',
                border: `1px solid ${headerBorderRgba}`,
                borderRadius: '14px',
                padding: '14px 16px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontSize: '0.73rem',
                  fontWeight: 900,
                  color: accentText,
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                  marginBottom: '10px',
                }}
              >
                <FiList size={14} />
                <span>INSTRUCCIONES DE EJECUCIÓN</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                {parsedPreview.stepsList.map((step, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      background: 'var(--fgt-bg-15-23-42-075)',
                      border: '1px solid var(--fgt-border-255-255-255-006)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                    }}
                  >
                    <span
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        background: accentStrong,
                        color: '#050a18',
                        fontSize: '0.74rem',
                        fontWeight: 900,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '1px',
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span
                      style={{
                        fontSize: '0.84rem',
                        color: 'var(--fg-text-soft)',
                        lineHeight: 1.5,
                      }}
                    >
                      {step}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              {onAddExercise && (
                <button
                  type="button"
                  onClick={() => {
                    triggerWorkingGesture(1200);
                    setTimeout(() => triggerHappyGesture(2200), 1200);
                    onAddExercise(previewExercise);
                    setPreviewExercise(null);
                  }}
                  style={{
                    flex: 1,
                    background: 'rgba(59, 130, 246, 0.18)',
                    color: 'var(--fgt-text-93c5fd)',
                    border: '1px solid rgba(59, 130, 246, 0.45)',
                    borderRadius: '50px',
                    padding: '11px',
                    fontWeight: 900,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <FiPlus size={15} /> Añadir a Mi Rutina
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewExercise(null)}
                style={{
                  flex: 1,
                  background: accentStrong,
                  color: '#050a18',
                  border: 'none',
                  borderRadius: '50px',
                  padding: '11px',
                  fontWeight: 900,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
