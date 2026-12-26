'use client';

import React, { useState, useRef, useEffect, Fragment } from 'react';
import {
  FiX,
  FiArrowUp,
  FiRefreshCw,
  FiActivity,
  FiPackage,
  FiZap,
  FiShield,
  FiClipboard,
  FiCheckCircle,
  FiAlertCircle,
  FiClock,
  FiMaximize2,
  FiMinimize2,
  FiShoppingCart,
  FiEye,
  FiStar,
  FiLayers,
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

const BACKEND_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const API_URL = `${BACKEND_BASE}/tienda`;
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

export interface BotStoreProductItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  originalPrice?: number;
  finalPrice?: number;
  discount?: number;
  effectiveDiscount?: number;
  eventName?: string | null;
  stock: number;
  imageUrl?: string;
  tags?: string[];
  ratingAvg?: number;
  ratingCount?: number;
}

export interface BotStoreCategoryChip {
  key: string;
  label: string;
  count: number;
  queryText: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  /** Fecha y hora en que entró el mensaje (ms). */
  at?: number;
  /** Agente que escribió el mensaje (para la firma bajo la burbuja). */
  agent?: AgentPersona;
  products?: BotStoreProductItem[];
  categoryChips?: BotStoreCategoryChip[];
}

interface FrameBotProps {
  userId?: string;
  userName?: string;
  currentBranchId?: string;
  shape?: 'rectangle' | 'square' | 'circle' | 'hexagon';
  onViewProduct?: (prod: BotStoreProductItem) => void;
  onAddToCart?: (prod: BotStoreProductItem, qty?: number) => void;
  onCartUpdated?: () => void;
  onFavoritesUpdated?: () => void;
}

interface StoreQuickQuery {
  id: string;
  icon: 'mass' | 'pickup' | 'promos' | 'gear' | 'catalog';
  label: string;
  text: string;
}

const AUTOMATED_QUERIES: StoreQuickQuery[] = [
  {
    id: 'mass',
    icon: 'mass',
    label: 'Suplementos: Masa y Fuerza',
    text: '¿Qué suplementos del catálogo me recomiendas para ganar masa muscular y fuerza?',
  },
  {
    id: 'pickup',
    icon: 'pickup',
    label: 'Retiro QR y Despacho',
    text: '¿Cómo funciona el Punto de Retiro en sucursal con código QR, el despacho BlueExpress y el envío de la boleta al correo?',
  },
  {
    id: 'promos',
    icon: 'promos',
    label: 'Combos y Promos',
    text: '¿Qué combos, packs o promociones con descuento tienen disponibles actualmente?',
  },
  {
    id: 'gear',
    icon: 'gear',
    label: 'Straps y Equipamiento',
    text: '¿Qué accesorios y equipamiento como straps o muñequeras tienen disponibles para proteger mis articulaciones?',
  },
  {
    id: 'catalog',
    icon: 'catalog',
    label: 'Ver Precios y Stock',
    text: 'Muéstrame el catálogo de productos disponibles con sus precios y stock.',
  },
];

function buildInitialStoreGreeting(
  persona: AgentPersona,
  firstName: string,
): string {
  if (persona === 'atenea') {
    return `¡Hola, **${firstName}**! Soy **Atenea**, tu cómplice favorita en **FrameGym Store**.\n\nCuéntame qué estás buscando hoy: puedo **agregar o quitar productos de tu carrito**, **guardar tus favoritos** o rastrearte las mejores promos y stock en vivo:`;
  }
  return `Sistemas en línea, **${firstName}**. Soy **Atlas**, tu asistente táctico de **FrameGym Store**.\n\nPuedo **agregar o quitar productos de tu carrito**, **marcarlos como favoritos** o buscar suplementos y stock en vivo:`;
}

export default function FrameBotChat({
  userId,
  userName,
  currentBranchId,
  shape,
  onViewProduct,
  onAddToCart,
  onCartUpdated,
  onFavoritesUpdated,
}: FrameBotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTriggerHovered, setIsTriggerHovered] = useState(false);
  const [isHeaderHovered, setIsHeaderHovered] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  // Selector de perfil persistente (Atlas / Atenea) + popover de volumen
  const [selectedAgent, setSelectedAgent] = useState<AgentPersona>('atlas');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isVolumeOpen, setIsVolumeOpen] = useState(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

  const [isWorkingCart, setIsWorkingCart] = useState(false);
  const [isSearchingStore, setIsSearchingStore] = useState(false);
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

  const [fallbackProductModal, setFallbackProductModal] =
    useState<BotStoreProductItem | null>(null);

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
        text: buildInitialStoreGreeting('atlas', 'Patrick'),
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
    setIsWorkingCart(true);
    workingTimerRef.current = setTimeout(() => {
      setIsWorkingCart(false);
    }, durationMs);
  };

  const triggerSearchingGesture = (durationMs = 1200) => {
    if (searchingTimerRef.current) clearTimeout(searchingTimerRef.current);
    setIsSearchingStore(true);
    searchingTimerRef.current = setTimeout(() => {
      setIsSearchingStore(false);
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

    const extractCleanFirst = (raw?: string) => {
      if (!raw) return '';
      const trimmed = raw.trim();
      if (
        !trimmed ||
        trimmed.toLowerCase().includes('atleta') ||
        trimmed.toLowerCase().includes('framegym')
      ) {
        return '';
      }
      return trimmed.split(/\s+/)[0];
    };

    const fromProp = extractCleanFirst(userName);
    if (fromProp && isMounted) {
      setRealFirstName(fromProp);
    }

    const fetchProfileFirstName = async () => {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser) return;
        const token = await currentUser.getIdToken();
        const res = await apiFetch(`${BACKEND_BASE}/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const prof = await res.json();
          const rawNombre = String(
            prof?.nombre || prof?.profile?.nombre || '',
          ).trim();
          const firstOnly = extractCleanFirst(rawNombre);
          if (firstOnly && isMounted) {
            setRealFirstName(firstOnly);
          }
        }
      } catch {}
    };

    fetchProfileFirstName();
    const unsub = auth.onAuthStateChanged((u) => {
      if (u) fetchProfileFirstName();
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
            text: buildInitialStoreGreeting(selectedAgent, realFirstName),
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
        ? `¡Hola, **${realFirstName}**! Soy **Atenea** y ya tomé el mando de **FrameGym Store**. Dime qué suplemento, accesorio o promo te tienta hoy y lo sumamos al tiro.`
        : `Sistemas tácticos restablecidos, **${realFirstName}**. Soy **Atlas**, nuevamente al mando de **FrameGym Store**. ¿Qué producto o stock deseas consultar?`;

    setMessages((prev) => {
      if (prev.length <= 1) {
        return [
          {
            role: 'model',
            text: buildInitialStoreGreeting(newPersona, realFirstName),
          },
        ];
      }
      return [...prev, { role: 'model', text: switchMsg }];
    });

    speakAtlasText(switchMsg, { persona: newPersona });
  };

  const renderQueryIcon = (iconType: StoreQuickQuery['icon']) => {
    switch (iconType) {
      case 'mass':
        return <FiActivity size={13} />;
      case 'pickup':
        return <FiPackage size={13} />;
      case 'promos':
        return <FiZap size={13} />;
      case 'gear':
        return <FiShield size={13} />;
      case 'catalog':
        return <FiClipboard size={13} />;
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
    : isWorkingCart
      ? 'working'
      : loading || isTranscribingAudio
        ? 'thinking'
        : isSearchingStore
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

    const payloadBody = JSON.stringify({
      message: cleanText,
      history: updatedMessages
        .slice(-7, -1)
        .map((m) => ({ role: m.role, text: m.text })),
      currentBranchId:
        currentBranchId ||
        localStorage.getItem('framegym_selected_branch') ||
        '',
      userName: realFirstName,
      userId: userId || auth.currentUser?.uid || '',
      agentPersona: selectedAgent,
    });

    try {
      let res = await apiFetch(`${ATLAS_PYTHON_URL}/tienda/chatbot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadBody,
      }).catch(() => null);

      if (!res || !res.ok) {
        res = await apiFetch(`${API_URL}/chatbot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadBody,
        });
      }

      if (!res.ok) throw new Error('Error en respuesta del servidor');

      const data = await res.json();
      const rawReply = String(
        data.reply ||
          'Aquí tienes la información de nuestro catálogo FrameGym.',
      ).replace(/FrameBot/gi, agentTitle);

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: rawReply,
          products: Array.isArray(data.products) ? data.products : undefined,
          categoryChips: Array.isArray(data.categoryChips)
            ? data.categoryChips
            : undefined,
        },
      ]);

      if (data.refreshCart || data.refreshFavorites) {
        triggerWorkingGesture(1100);
        setTimeout(() => triggerHappyGesture(2400), 1100);
        if (data.refreshCart && onCartUpdated) {
          onCartUpdated();
        }
        if (data.refreshFavorites && onFavoritesUpdated) {
          onFavoritesUpdated();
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

  const resetChat = () => {
    stopVoiceDictation();
    stopAtlasSpeech();
    setHasError(false);
    triggerHappyGesture(2200);
    const resetMsg = isAtenea
      ? `¡Chat limpiecito y listo, **${realFirstName}**! Soy **Atenea**, conectada al inventario y a tu carrito en vivo. ¿Qué buscamos ahora?`
      : `Historial reiniciado, **${realFirstName}**. Todos los sistemas de **Atlas** están conectados al inventario y a tu carrito en vivo. ¿Qué producto o categoría revisamos?`;
    setMessages([
      {
        role: 'model',
        text: resetMsg,
      },
    ]);
    speakAtlasText(resetMsg, { persona: selectedAgent });
  };

  const handleInspectProduct = (prod: BotStoreProductItem) => {
    triggerSearchingGesture(1400);
    if (onViewProduct) {
      onViewProduct(prod);
    } else {
      setFallbackProductModal(prod);
    }
  };

  const handleAddProductFromChat = (prod: BotStoreProductItem) => {
    triggerWorkingGesture(1400);
    setTimeout(() => triggerHappyGesture(2200), 1400);
    if (onAddToCart) {
      onAddToCart(prod, 1);
    }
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

  return (
    <div
      className="fg-agent-chat"
      data-chat-theme={chatThemeId}
      data-agent={selectedAgent}
      style={{ display: 'contents' }}
    >
      <style>{`
        .atlas-store-trigger {
          position: fixed;
          bottom: 30px;
          right: 112px;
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
        .atlas-store-trigger:hover {
          transform: translateY(-5px) scale(1.08);
          filter: drop-shadow(0 14px 26px var(--fgt-shadow-0-0-0-08));
        }
        .atlas-store-trigger:active {
          transform: translateY(-2px) scale(0.98);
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
        .atlas-store-trigger:hover .atlas-trigger-aura {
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
          filter: drop-shadow(0 4px 10px ${'color-mix(in srgb, var(--ac-accent) 35%, transparent)'});
        }

        .atlas-store-window {
          position: fixed;
          bottom: 30px;
          right: 112px;
          width: 550px;
          max-width: calc(100vw - 130px);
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

        .atlas-store-window.expanded {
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

        .atlas-cat-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
          gap: 8px;
          margin-top: 10px;
        }

        .atlas-cat-btn {
          background: var(--fgt-bg-8-13-27-092);
          border: 1px solid color-mix(in srgb, var(--ac-tone) 35%, transparent);
          border-radius: 10px;
          padding: 8px 10px;
          color: var(--fg-text-3);
          font-size: 0.75rem;
          font-weight: 800;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          transition: all 0.18s ease;
        }
        .atlas-cat-btn:hover {
          border-color: ${accentColor};
          background: ${'color-mix(in srgb, var(--ac-accent) 15%, transparent)'};
          color: ${accentColor};
        }

        .atlas-store-products-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
          gap: 10px;
          margin-top: 12px;
        }

        .atlas-store-product-card {
          background: var(--ac-surface);
          border: 1px solid ${headerBorderRgba};
          border-radius: 14px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          transition: transform 0.2s ease, border-color 0.2s ease;
        }
        .atlas-store-product-card:hover {
          transform: translateY(-2px);
          border-color: ${accentColor};
        }

        .atlas-prod-img-box {
          position: relative;
          height: 125px;
          background: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 8px;
          cursor: pointer;
        }
        .atlas-prod-img-box img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .atlas-prod-discount-badge {
          position: absolute;
          top: 8px;
          left: 8px;
          background: #ef4444;
          color: var(--fg-text);
          font-size: 0.65rem;
          font-weight: 900;
          padding: 3px 7px;
          border-radius: 999px;
          letter-spacing: 0.4px;
        }

        .atlas-prod-stock-badge {
          position: absolute;
          bottom: 6px;
          right: 6px;
          font-size: 0.64rem;
          font-weight: 800;
          padding: 2px 7px;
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
          className="atlas-store-trigger"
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
        <div className={`atlas-store-window ${isExpanded ? 'expanded' : ''}`}>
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
                            isWorkingCart ||
                            isSearchingStore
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
                  ) : isWorkingCart ? (
                    <>
                      <FiClock size={12} />
                      <span>
                        Trabajando: Actualizando tu carrito/favoritos...
                      </span>
                    </>
                  ) : loading ? (
                    <>
                      <FiClock size={12} />
                      <span>
                        Pensando y verificando inventario en tiempo real...
                      </span>
                    </>
                  ) : isSearchingStore ? (
                    <>
                      <FiClock size={12} />
                      <span>Buscando ficha técnica del producto...</span>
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
                      <span>Inventario en vivo</span>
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
                        msg.categoryChips &&
                        msg.categoryChips.length > 0 && (
                          <div className="atlas-cat-grid">
                            {msg.categoryChips.map((chip) => (
                              <button
                                key={chip.key}
                                type="button"
                                disabled={loading}
                                onClick={() => {
                                  triggerSearchingGesture(800);
                                  sendMessage(chip.queryText);
                                }}
                                className="atlas-cat-btn"
                              >
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  <FiLayers size={12} color={accentText} />
                                  {chip.label}
                                </span>
                                <span
                                  style={{
                                    background:
                                      'color-mix(in srgb, var(--ac-accent) 18%, transparent)',
                                    color: accentText,
                                    fontSize: '0.68rem',
                                    padding: '2px 6px',
                                    borderRadius: '999px',
                                  }}
                                >
                                  {chip.count}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                      {isBot && msg.products && msg.products.length > 0 && (
                        <div className="atlas-store-products-grid">
                          {msg.products.map((prod) => {
                            const basePrice = Number(
                              prod.originalPrice ?? prod.price ?? 0,
                            );
                            const finalPrice = Number(
                              prod.finalPrice ?? prod.price ?? 0,
                            );
                            const discountPct = Number(
                              prod.effectiveDiscount ?? prod.discount ?? 0,
                            );
                            const hasDiscount = discountPct > 0;
                            const stockNum = Number(prod.stock ?? 0);

                            return (
                              <div
                                key={prod.id}
                                className="atlas-store-product-card"
                              >
                                <div>
                                  <div
                                    className="atlas-prod-img-box"
                                    onClick={() => handleInspectProduct(prod)}
                                    title="Haz clic para ver el producto en formato tienda"
                                  >
                                    {hasDiscount && (
                                      <span className="atlas-prod-discount-badge">
                                        -{discountPct}% OFF
                                      </span>
                                    )}
                                    <img
                                      src={prod.imageUrl || '/placeholder.png'}
                                      alt={prod.name}
                                    />
                                    <span
                                      className="atlas-prod-stock-badge"
                                      style={{
                                        background:
                                          stockNum > 0
                                            ? 'var(--fgt-text-16-185-129-09)'
                                            : 'var(--fgt-text-239-68-68-09)',
                                        color: 'var(--fg-text)',
                                      }}
                                    >
                                      {stockNum > 0
                                        ? `Stock: ${stockNum} un.`
                                        : 'Sin Stock'}
                                    </span>
                                  </div>

                                  <div style={{ padding: '10px 12px' }}>
                                    {Array.isArray(prod.tags) &&
                                      prod.tags.length > 0 && (
                                        <div
                                          style={{
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            gap: '4px',
                                            marginBottom: '5px',
                                          }}
                                        >
                                          {prod.tags.slice(0, 2).map((t) => (
                                            <span
                                              key={t}
                                              style={{
                                                fontSize: '0.62rem',
                                                fontWeight: 800,
                                                textTransform: 'uppercase',
                                                background:
                                                  'color-mix(in srgb, var(--ac-accent) 14%, transparent)',
                                                color: accentText,
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                              }}
                                            >
                                              {t}
                                            </span>
                                          ))}
                                        </div>
                                      )}

                                    <div
                                      onClick={() => handleInspectProduct(prod)}
                                      style={{
                                        fontWeight: 900,
                                        fontSize: '0.84rem',
                                        color: 'var(--fg-text)',
                                        cursor: 'pointer',
                                        lineHeight: 1.3,
                                        marginBottom: '6px',
                                      }}
                                    >
                                      {prod.name}
                                    </div>

                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        fontSize: '0.7rem',
                                        color: 'var(--fg-text-muted)',
                                        marginBottom: '6px',
                                      }}
                                    >
                                      <FiStar
                                        size={12}
                                        color="var(--fg-gold-text)"
                                        fill="var(--fg-gold-text)"
                                      />
                                      <span>
                                        {prod.ratingAvg
                                          ? Number(prod.ratingAvg).toFixed(1)
                                          : '5.0'}{' '}
                                        ({prod.ratingCount || 0})
                                      </span>
                                    </div>

                                    {hasDiscount ? (
                                      <div>
                                        <span
                                          style={{
                                            fontSize: '0.72rem',
                                            color: 'var(--fg-text-muted)',
                                            textDecoration: 'line-through',
                                            marginRight: '6px',
                                          }}
                                        >
                                          ${basePrice.toLocaleString('es-CL')}
                                        </span>
                                        <strong
                                          style={{
                                            fontSize: '0.98rem',
                                            color: accentText,
                                            fontWeight: 900,
                                          }}
                                        >
                                          ${finalPrice.toLocaleString('es-CL')}
                                        </strong>
                                      </div>
                                    ) : (
                                      <strong
                                        style={{
                                          fontSize: '0.98rem',
                                          color: accentText,
                                          fontWeight: 900,
                                        }}
                                      >
                                        ${finalPrice.toLocaleString('es-CL')}
                                      </strong>
                                    )}
                                  </div>
                                </div>

                                <div
                                  style={{
                                    padding: '0 12px 12px 12px',
                                    display: 'flex',
                                    gap: '6px',
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleInspectProduct(prod)}
                                    style={{
                                      flex: 1,
                                      background:
                                        'var(--fgt-bg-255-255-255-008)',
                                      color: 'var(--fg-text-3)',
                                      border:
                                        '1px solid var(--fgt-border-255-255-255-018)',
                                      borderRadius: '8px',
                                      padding: '7px 8px',
                                      fontSize: '0.7rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: '4px',
                                    }}
                                  >
                                    <FiEye size={12} /> Ver Producto
                                  </button>

                                  {onAddToCart && (
                                    <button
                                      type="button"
                                      disabled={stockNum <= 0}
                                      onClick={() =>
                                        handleAddProductFromChat(prod)
                                      }
                                      style={{
                                        flex: 1,
                                        background:
                                          stockNum > 0
                                            ? accentStrong
                                            : '#475569',
                                        color: '#050a18',
                                        border: 'none',
                                        borderRadius: '8px',
                                        padding: '7px 8px',
                                        fontSize: '0.7rem',
                                        fontWeight: 900,
                                        cursor:
                                          stockNum > 0
                                            ? 'pointer'
                                            : 'not-allowed',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '4px',
                                      }}
                                    >
                                      <FiShoppingCart size={12} /> Añadir
                                    </button>
                                  )}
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

      {fallbackProductModal && (
        <div
          onClick={() => setFallbackProductModal(null)}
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
              background: 'var(--fgt-bg-0f172a)',
              border: `1px solid ${headerBorderRgba}`,
              borderRadius: '22px',
              maxWidth: '520px',
              width: '100%',
              padding: '24px',
              color: 'var(--fg-text)',
              boxShadow: '0 30px 70px var(--fgt-shadow-0-0-0-09)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: '12px',
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 900,
                    color: accentText,
                  }}
                >
                  FRAMEGYM SELECT • STOCK: {fallbackProductModal.stock} UN.
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '1.25rem' }}>
                  {fallbackProductModal.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFallbackProductModal(null)}
                className="atlas-header-btn"
              >
                <FiX size={18} />
              </button>
            </div>

            <div
              style={{
                background: '#ffffff',
                borderRadius: '14px',
                padding: '14px',
                display: 'flex',
                justifyContent: 'center',
                marginBottom: '14px',
              }}
            >
              <img
                src={fallbackProductModal.imageUrl || '/placeholder.png'}
                alt={fallbackProductModal.name}
                style={{ maxHeight: '200px', objectFit: 'contain' }}
              />
            </div>

            <p
              style={{
                fontSize: '0.86rem',
                color: 'var(--fg-text-soft)',
                lineHeight: 1.55,
              }}
            >
              {fallbackProductModal.description ||
                'Producto oficial del catálogo FrameGym Store.'}
            </p>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '16px',
              }}
            >
              <strong style={{ fontSize: '1.4rem', color: accentColor }}>
                $
                {Number(
                  fallbackProductModal.finalPrice ??
                    fallbackProductModal.price ??
                    0,
                ).toLocaleString('es-CL')}
              </strong>
              <button
                type="button"
                onClick={() => setFallbackProductModal(null)}
                style={{
                  background: accentStrong,
                  color: '#050a18',
                  border: 'none',
                  borderRadius: '50px',
                  padding: '10px 22px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
