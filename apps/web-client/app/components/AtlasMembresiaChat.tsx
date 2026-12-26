'use client';

import React, { useState, useRef, useEffect, Fragment } from 'react';
import {
  FiX,
  FiArrowUp,
  FiRefreshCw,
  FiMapPin,
  FiUpload,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiAlertTriangle,
  FiShield,
  FiMessageSquare,
  FiActivity,
  FiClipboard,
  FiLifeBuoy,
  FiZap,
  FiMaximize2,
  FiMinimize2,
  FiMic,
  FiMicOff,
  FiCheck,
  FiSlash,
  FiArrowLeft,
  FiVolume1,
  FiVolume2,
  FiVolumeX,
  FiSettings,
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

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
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

type GuidedFlowStep =
  | 'none'
  | 'branch_select_sede'
  | 'branch_ask_reason'
  | 'branch_confirm'
  | 'medical_ask_folio'
  | 'medical_ask_days'
  | 'medical_ask_reason'
  | 'medical_ask_file'
  | 'medical_confirm';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  /** Fecha y hora en que entró el mensaje (ms). */
  at?: number;
  /** Agente que escribió el mensaje (para la firma bajo la burbuja). */
  agent?: AgentPersona;
  actionCard?:
    | 'none'
    | 'renew_Shortcut'
    | 'branch_picker'
    | 'branch_confirm_buttons'
    | 'medical_days_picker'
    | 'medical_file_uploader'
    | 'medical_confirm_buttons';
  resolved?: boolean;
}

interface SucursalOption {
  id: string;
  Nombre: string;
  Comuna: string;
  Dirección: string;
}

interface AtlasMembresiaProps {
  uid: string;
  userName?: string;
  userEmail?: string;
  currentPlanName?: string;
  currentBranchName?: string;
  daysRemaining?: number | null;
  shape?: 'rectangle' | 'square' | 'circle' | 'hexagon';
  onTriggerRenew?: () => void;
  onTriggerChangePlan?: () => void;
  onTriggerArrangementModal?: () => void;
  onTicketCreated?: () => void;
  /** Abre el chat directo en el trámite de Cambio de Sede (p. ej. desde Mi Cuenta). */
  autoStartBranchChange?: boolean;
}

interface QuickQueryItem {
  id: string;
  icon: 'options' | 'branch' | 'medical' | 'arrangement' | 'tickets';
  label: string;
  text: string;
  themeClass: string;
}

const AUTOMATED_QUERIES: QuickQueryItem[] = [
  {
    id: 'options',
    icon: 'options',
    label: 'Opciones: Renovar, Cambiar o Baja',
    text: 'Explícame cómo funcionan las opciones de renovar, cambiar de plan y cancelar suscripción y cuáles son sus consecuencias.',
    themeClass: 'chip-amber',
  },
  {
    id: 'branch',
    icon: 'branch',
    label: 'Tramitar Cambio de Sede',
    text: 'Quiero tramitar un cambio de sede.',
    themeClass: 'chip-cyan',
  },
  {
    id: 'medical',
    icon: 'medical',
    label: 'Congelar por Lesión Médica',
    text: 'Necesito congelar mi membresía por lesión médica.',
    themeClass: 'chip-emerald',
  },
  {
    id: 'arrangement',
    icon: 'arrangement',
    label: 'Solicitar Arreglo con mi Sede',
    text: 'Quiero conversar un arreglo o ajuste de mi membresía con mi sede antes de darme de baja.',
    themeClass: 'chip-violet',
  },
  {
    id: 'tickets',
    icon: 'tickets',
    label: 'Ver Estado de Mis Tickets',
    text: 'Muéstrame el estado actual de mis solicitudes y tickets de membresía.',
    themeClass: 'chip-rose',
  },
];

function extractCleanFirstName(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase().includes('socio') ||
    trimmed.toLowerCase().includes('atleta') ||
    trimmed.toLowerCase().includes('framegym')
  ) {
    return '';
  }
  return trimmed.split(/\s+/)[0];
}

function isMembershipRelatedTicket(tk: any): boolean {
  const cat = String(tk?.categoriaModulo || '').toUpperCase();
  const sub = String(tk?.subtipo || '').toUpperCase();
  const tipo = String(tk?.tipo || '').toLowerCase();
  const titulo = String(tk?.titulo || '').toLowerCase();

  if (
    sub === 'CAMBIO_SEDE' ||
    sub === 'CONGELAMIENTO_MEDICO' ||
    sub === 'ARREGLO_MEMBRESIA' ||
    sub === 'BAJA_MEMBRESIA'
  ) {
    return true;
  }

  if (
    tipo.includes('sede') ||
    tipo.includes('médic') ||
    tipo.includes('medic') ||
    tipo.includes('congelamiento') ||
    tipo.includes('arreglo') ||
    tipo.includes('baja') ||
    tipo.includes('membres') ||
    titulo.includes('sede') ||
    titulo.includes('congelamiento') ||
    titulo.includes('folio #') ||
    titulo.includes('arreglo') ||
    titulo.includes('baja de suscripción')
  ) {
    return true;
  }

  if (cat === 'MEMBRESIA' && tipo !== 'consulta') {
    return true;
  }

  return false;
}

function buildInitialMembershipGreeting(
  persona: AgentPersona,
  firstName: string,
  planName: string,
  branchName: string,
  daysRemaining: number | null,
  isExpiringSoon: boolean,
): string {
  const safePlan = planName || 'SIN PLAN ACTIVO';
  if (persona === 'atenea') {
    return isExpiringSoon
      ? `¡Hola, **${firstName}**! Soy **Atenea**, tu agente personal de **Membresías FrameGym**.\n\n**Ojo al dato:** Tu plan **${safePlan}** en **${branchName}** vence en **${daysRemaining} día(s)**. Podemos renovarlo en un clic o iniciar cualquier trámite guiado conmigo.`
      : `¡Hola, **${firstName}**! Soy **Atenea**, tu agente personal de **Membresías FrameGym**.\n\nYa tengo a la vista tu plan **${safePlan}** en **${branchName}**. Toca los botones de colores de abajo o mándame un audio si quieres tramitar un **cambio de sede**, un **congelamiento por lesión médica** o revisar las opciones de tu plan:`;
  }

  return isExpiringSoon
    ? `Sistemas en línea, **${firstName}**. Soy **Atlas**, tu agente táctico de **Membresías**.\n\n**Aviso de vencimiento:** Tu plan **${safePlan}** en **${branchName}** vence en **${daysRemaining} día(s)**. Puedes renovarlo desde aquí o iniciar un trámite guiado conmigo.`
    : `Sistemas en línea, **${firstName}**. Soy **Atlas**, tu agente táctico de **Membresías FrameGym**.\n\nEstoy sincronizado con tu plan **${safePlan}** en **${branchName}**. Usa los botones de colores de abajo o háblame por micrófono para tramitar un **cambio de sede**, un **congelamiento por lesión médica** o revisar las opciones de tu plan:`;
}

export default function AtlasMembresiaChat({
  uid,
  userName = 'Patrick',
  userEmail = '',
  currentPlanName = 'SIN PLAN ACTIVO',
  currentBranchName = 'Sucursal FrameGym',
  daysRemaining = null,
  shape,
  onTriggerRenew,
  onTriggerArrangementModal,
  onTicketCreated,
  autoStartBranchChange = false,
}: AtlasMembresiaProps) {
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

  const [activeView, setActiveView] = useState<'chat' | 'tickets'>('chat');
  const [guidedStep, setGuidedStep] = useState<GuidedFlowStep>('none');

  const [sucursales, setSucursales] = useState<SucursalOption[]>([]);
  const [draftBranchTarget, setDraftBranchTarget] =
    useState<SucursalOption | null>(null);
  const [draftBranchReason, setDraftBranchReason] = useState('');
  const [submittingBranch, setSubmittingBranch] = useState(false);

  const [draftFolioMedico, setDraftFolioMedico] = useState('');
  const [draftDiasReposo, setDraftDiasReposo] = useState('15');
  const [draftJustificativo, setDraftJustificativo] = useState('');
  const [draftMedicalFile, setDraftMedicalFile] = useState<File | null>(null);
  const [submittingMedical, setSubmittingMedical] = useState(false);

  const [myTickets, setMyTickets] = useState<any[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const [isHappyMoment, setIsHappyMoment] = useState(false);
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

  const [realFirstName, setRealFirstName] = useState(
    () => extractCleanFirstName(userName) || 'Patrick',
  );

  const isExpiringSoon =
    daysRemaining !== null && daysRemaining <= 5 && daysRemaining >= 0;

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
    [],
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

  const triggerHappyGesture = (durationMs = 2600) => {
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
      if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fromProp = extractCleanFirstName(userName);
    if (fromProp && isMounted) {
      setRealFirstName(fromProp);
    }

    const fetchProfileFirstName = async () => {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser) return;
        const token = await currentUser.getIdToken();
        const res = await apiFetch(`${BACKEND_URL}/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const prof = await res.json();
          const rawNombre = String(
            prof?.nombre || prof?.profile?.nombre || '',
          ).trim();
          const firstOnly = extractCleanFirstName(rawNombre);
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
    const initialGreeting = buildInitialMembershipGreeting(
      selectedAgent,
      realFirstName,
      currentPlanName,
      currentBranchName,
      daysRemaining,
      isExpiringSoon,
    );

    setMessages((prev) => {
      if (prev.length <= 1 && guidedStep === 'none') {
        return [
          {
            role: 'model',
            text: initialGreeting,
            actionCard: isExpiringSoon ? 'renew_Shortcut' : 'none',
          },
        ];
      }
      return prev;
    });
  }, [
    setMessages,
    selectedAgent,
    realFirstName,
    currentPlanName,
    currentBranchName,
    daysRemaining,
    isExpiringSoon,
    guidedStep,
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen, activeView]);

  useEffect(() => {
    apiFetch(`${BACKEND_URL}/sucursales`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setSucursales(data);
        }
      })
      .catch(() => {});
  }, []);

  const fetchUserTickets = async () => {
    if (!uid) return;
    setLoadingTickets(true);
    try {
      const res = await apiFetch(`${BACKEND_URL}/membership/tickets/user/${uid}`);
      if (res.ok) {
        const list = await res.json();
        const filtered = Array.isArray(list)
          ? list.filter(isMembershipRelatedTicket)
          : [];
        setMyTickets(filtered);
      }
    } catch {
      setMyTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  };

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
        ? `¡Hola, **${realFirstName}**! Soy **Atenea** y ya tomé el control de tus **Membresías FrameGym**. Dime qué trámite o consulta vemos hoy, que lo resolvemos rapidito.`
        : `Sistemas tácticos restablecidos, **${realFirstName}**. Soy **Atlas**, nuevamente a cargo de tus **Membresías FrameGym**. ¿En qué gestión te ayudo?`;

    setMessages((prev) => {
      if (prev.length <= 1 && guidedStep === 'none') {
        return [
          {
            role: 'model',
            text: buildInitialMembershipGreeting(
              newPersona,
              realFirstName,
              currentPlanName,
              currentBranchName,
              daysRemaining,
              isExpiringSoon,
            ),
            actionCard: isExpiringSoon ? 'renew_Shortcut' : 'none',
          },
        ];
      }
      return [...prev, { role: 'model', text: switchMsg }];
    });

    speakAtlasText(switchMsg, { persona: newPersona });
  };

  // =========================================================================
  // 1. FLUJO GUIADO CONVERSACIONAL: CAMBIO DE SEDE
  // =========================================================================
  const startGuidedBranchFlow = () => {
    setActiveView('chat');
    setDraftBranchTarget(null);
    setDraftBranchReason('');
    setGuidedStep('branch_select_sede');

    const availableTargets = sucursales.filter(
      (b) => b.Nombre.toLowerCase() !== currentBranchName.toLowerCase(),
    );
    const listToUse =
      availableTargets.length > 0 ? availableTargets : sucursales;

    const branchListText = listToUse
      .map((b) => `• **${b.Nombre}** (${b.Comuna} — ${b.Dirección})`)
      .join('\n');

    const botQuestion = isAtenea
      ? `¡Cambiamos de sede, **${realFirstName}**! Actualmente estás en **${currentBranchName}**.\n\n**Paso 1 de 2:** ¿A cuál de nuestras sucursales te quieres mover?\n\n${branchListText}\n\n*(Elige una sede en los botones de abajo o dímela por voz)*:`
      : `Iniciando protocolo de **Cambio de Sede**, **${realFirstName}**. Actualmente estás registrado en **${currentBranchName}**.\n\n**Paso 1 de 2:** ¿A cuál de nuestras sucursales deseas trasladar tu membresía?\n\n${branchListText}\n\n*(Selecciona una sede en los botones de abajo o dímela por voz)*:`;

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        text: 'Quiero tramitar un cambio de sede.',
      },
      {
        role: 'model',
        text: botQuestion,
        actionCard: 'branch_picker',
      },
    ]);
    speakAtlasText(
      isAtenea
        ? `¡Cambiamos de sede, ${realFirstName}! ¿A cuál de nuestras sucursales te quieres mover?`
        : `Iniciando protocolo de Cambio de Sede, ${realFirstName}. ¿A cuál de nuestras sucursales deseas trasladar tu membresía?`,
      { persona: selectedAgent },
    );
  };

  const handleSelectBranchTarget = (branch: SucursalOption) => {
    setDraftBranchTarget(branch);
    setGuidedStep('branch_ask_reason');

    const botQuestion = `Perfecto, **${realFirstName}**. He seleccionado **${branch.Nombre}** (${branch.Comuna}) como tu nueva sede de destino.\n\n**Paso 2 de 2:** Por favor, dime o escribe el **motivo de tu traslado** y la **fecha estimada en que asistirás** a la sucursal:`;

    setMessages((prev) => [
      ...prev.map((m) =>
        m.actionCard === 'branch_picker' ? { ...m, resolved: true } : m,
      ),
      {
        role: 'user',
        text: `Quiero cambiarme a ${branch.Nombre}`,
      },
      {
        role: 'model',
        text: botQuestion,
        actionCard: 'none',
      },
    ]);
    speakAtlasText(botQuestion, { persona: selectedAgent });
  };

  const handleConfirmBranchTicket = async () => {
    if (
      !uid ||
      !draftBranchTarget ||
      !draftBranchReason.trim() ||
      submittingBranch
    ) {
      return;
    }

    setSubmittingBranch(true);
    setHasError(false);

    try {
      const res = await apiFetch(`${BACKEND_URL}/membership/tickets/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid,
          userName: realFirstName,
          userEmail,
          subtipo: 'CAMBIO_SEDE',
          titulo: `Solicitud de Cambio de Sede a ${draftBranchTarget.Nombre}`,
          descripcion: draftBranchReason.trim(),
          sedeActual: currentBranchName,
          sedeDestino: draftBranchTarget.Nombre,
          sedeDestinoId: draftBranchTarget.id,
          planActual: currentPlanName,
        }),
      });

      if (!res.ok) throw new Error('No se pudo registrar el ticket');

      const targetName = draftBranchTarget.Nombre;
      setGuidedStep('none');
      setDraftBranchTarget(null);
      setDraftBranchReason('');

      const botMsg = `**Trámite confirmado y registrado con éxito, ${realFirstName}.**\n\nHe ingresado tu solicitud de traslado desde **${currentBranchName}** hacia **${targetName}** en el **Centro de Soporte**.\n\nPuedes revisar su avance en cualquier momento pulsando el botón superior **Mis Tickets**.`;

      setMessages((prev) => [
        ...prev.map((m) =>
          m.actionCard === 'branch_confirm_buttons'
            ? { ...m, resolved: true }
            : m,
        ),
        {
          role: 'user',
          text: 'Confirmar Trámite de Cambio de Sede',
        },
        {
          role: 'model',
          text: botMsg,
        },
      ]);

      triggerHappyGesture(3200);
      speakAtlasText(botMsg, { persona: selectedAgent });
      if (onTicketCreated) onTicketCreated();
      fetchUserTickets();
    } catch (err: any) {
      setHasError(true);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: `Hubo un inconveniente al registrar el cambio de sede: ${
            err.message || 'Intenta nuevamente'
          }`,
        },
      ]);
    } finally {
      setSubmittingBranch(false);
    }
  };

  // Apertura automática del Cambio de Sede (una sola vez, cuando ya hay sedes).
  const autoBranchStartedRef = useRef(false);
  useEffect(() => {
    if (
      !autoStartBranchChange ||
      autoBranchStartedRef.current ||
      !sucursales.length
    )
      return;
    autoBranchStartedRef.current = true;
    setIsOpen(true);
    startGuidedBranchFlow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartBranchChange, sucursales.length]);

  // =========================================================================
  // 2. FLUJO GUIADO CONVERSACIONAL: CONGELAMIENTO POR LESIÓN MÉDICA
  // =========================================================================
  const startGuidedMedicalFlow = () => {
    setActiveView('chat');
    setDraftFolioMedico('');
    setDraftDiasReposo('15');
    setDraftJustificativo('');
    setDraftMedicalFile(null);
    setGuidedStep('medical_ask_folio');

    const botQuestion = isAtenea
      ? `¡A cuidarse primero, **${realFirstName}**! Vamos a tramitar tu **Congelamiento por Lesión Médica** paso a paso para tu **${currentPlanName}**.\n\n**Paso 1 de 4:** Dime o escribe el **número de folio** que aparece en tu certificado o examen médico *(ej: FOL-948210)*:`
      : `Entendido, **${realFirstName}**. Vamos a completar tu solicitud de **Congelamiento por Lesión Médica** paso a paso para tu **${currentPlanName}**.\n\n**Paso 1 de 4:** Por favor, dime o escribe el **número de folio** que aparece en tu certificado o examen médico *(ej: FOL-948210)*:`;

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        text: 'Necesito congelar mi membresía por lesión médica.',
      },
      {
        role: 'model',
        text: botQuestion,
        actionCard: 'none',
      },
    ]);
    speakAtlasText(botQuestion, { persona: selectedAgent });
  };

  const handleSelectMedicalDaysQuick = (daysValue: string) => {
    setDraftDiasReposo(daysValue);
    setGuidedStep('medical_ask_reason');

    const botQuestion = `Registrados **${daysValue} días de reposo**, **${realFirstName}**.\n\n**Paso 3 de 4:** Dime o escribe ahora un **breve justificativo o diagnóstico de la lesión** *(ej: Esguince de tobillo grado 2, indicación traumatológica de reposo deportivo)*:`;

    setMessages((prev) => [
      ...prev.map((m) =>
        m.actionCard === 'medical_days_picker' ? { ...m, resolved: true } : m,
      ),
      {
        role: 'user',
        text: `${daysValue} días de reposo`,
      },
      {
        role: 'model',
        text: botQuestion,
        actionCard: 'none',
      },
    ]);
    speakAtlasText(botQuestion, { persona: selectedAgent });
  };

  const handleMedicalFileSelected = (file: File | null) => {
    if (!file) return;
    setDraftMedicalFile(file);
    setGuidedStep('medical_confirm');

    const botQuestion = `He recibido el documento **${file.name}**, **${realFirstName}**. Revisa los datos de tu solicitud antes de enviarla:\n\n• **Plan a congelar:** ${currentPlanName} (${currentBranchName})\n• **Folio Médico:** #${draftFolioMedico}\n• **Días de reposo solicitados:** ${draftDiasReposo} días\n• **Justificativo:** ${draftJustificativo}\n• **Respaldo adjunto:** ${file.name}\n\n**¿Estás seguro de que deseas confirmar y enviar este trámite de Congelamiento Médico?**`;

    setMessages((prev) => [
      ...prev.map((m) =>
        m.actionCard === 'medical_file_uploader' ? { ...m, resolved: true } : m,
      ),
      {
        role: 'user',
        text: `Documento adjunto: ${file.name}`,
      },
      {
        role: 'model',
        text: botQuestion,
        actionCard: 'medical_confirm_buttons',
      },
    ]);
    speakAtlasText(
      `He recibido el documento médico, ${realFirstName}. ¿Estás seguro de que deseas confirmar y enviar este trámite de Congelamiento Médico?`,
      { persona: selectedAgent },
    );
  };

  const handleConfirmMedicalTicket = async () => {
    if (
      !uid ||
      !draftFolioMedico.trim() ||
      !draftJustificativo.trim() ||
      !draftMedicalFile ||
      submittingMedical
    ) {
      return;
    }

    setSubmittingMedical(true);
    setHasError(false);

    try {
      const formData = new FormData();
      formData.append('uid', uid);
      formData.append('userName', realFirstName);
      formData.append('userEmail', userEmail);
      formData.append('planActual', currentPlanName);
      formData.append('sedeActual', currentBranchName);
      formData.append('folioMedico', draftFolioMedico.trim());
      formData.append('diasReposo', String(draftDiasReposo || 15));
      formData.append('justificativo', draftJustificativo.trim());
      formData.append('archivo', draftMedicalFile);

      const res = await apiFetch(
        `${BACKEND_URL}/membership/tickets/medical-freeze`,
        {
          method: 'POST',
          body: formData,
        },
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.message || 'No se pudo enviar el certificado médico',
        );
      }

      const savedFolio = draftFolioMedico;
      const savedDays = draftDiasReposo;
      const savedFileName = draftMedicalFile.name;

      setGuidedStep('none');
      setDraftFolioMedico('');
      setDraftDiasReposo('15');
      setDraftJustificativo('');
      setDraftMedicalFile(null);

      const botMsg = `**Trámite médico confirmado y enviado, ${realFirstName}.**\n\n• **Folio Médico:** #${savedFolio}\n• **Días de reposo:** ${savedDays} días\n• **Archivo:** ${savedFileName}\n\nTu solicitud ya está en el **Centro de Soporte**. Apenas sea validada por administración, los **${savedDays} días** se sumarán automáticamente a la fecha de vencimiento de tu membresía.`;

      setMessages((prev) => [
        ...prev.map((m) =>
          m.actionCard === 'medical_confirm_buttons'
            ? { ...m, resolved: true }
            : m,
        ),
        {
          role: 'user',
          text: 'Confirmar Trámite de Congelamiento Médico',
        },
        {
          role: 'model',
          text: botMsg,
        },
      ]);

      triggerHappyGesture(3200);
      speakAtlasText(botMsg, { persona: selectedAgent });
      if (onTicketCreated) onTicketCreated();
      fetchUserTickets();
    } catch (err: any) {
      setHasError(true);
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: `Error al enviar la solicitud médica: ${
            err.message || 'Intenta nuevamente'
          }`,
        },
      ]);
    } finally {
      setSubmittingMedical(false);
    }
  };

  const handleCancelGuidedFlow = () => {
    setGuidedStep('none');
    setDraftBranchTarget(null);
    setDraftBranchReason('');
    setDraftFolioMedico('');
    setDraftDiasReposo('15');
    setDraftJustificativo('');
    setDraftMedicalFile(null);

    const cancelMsg = `Trámite cancelado, **${realFirstName}**. He descartado los datos temporales. ¿En qué otra consulta o gestión de tu membresía te ayudo?`;

    setMessages((prev) => [
      ...prev.map((m) =>
        m.actionCard && m.actionCard !== 'renew_Shortcut'
          ? { ...m, resolved: true }
          : m,
      ),
      {
        role: 'user',
        text: 'Cancelar Trámite',
      },
      {
        role: 'model',
        text: cancelMsg,
        actionCard: 'none',
      },
    ]);
    speakAtlasText(cancelMsg, { persona: selectedAgent });
  };

  // =========================================================================
  // 3. PROCESADOR DE MENSAJES
  // =========================================================================
  const sendMessage = async (textToSend: string) => {
    const cleanText = textToSend.trim();
    if (!cleanText || loading || submittingBranch || submittingMedical) return;

    stopVoiceDictation();
    setActiveView('chat');
    setInput('');

    if (
      guidedStep !== 'none' &&
      /^(cancelar|salir|abortar|cancelar tramite|no quiero)$/i.test(cleanText)
    ) {
      handleCancelGuidedFlow();
      return;
    }

    if (guidedStep === 'branch_select_sede') {
      const lower = cleanText.toLowerCase();
      const matched = sucursales.find(
        (b) =>
          b.Nombre.toLowerCase().includes(lower) ||
          b.Comuna.toLowerCase().includes(lower) ||
          lower.includes(
            b.Nombre.toLowerCase().replace('frame gym', '').trim(),
          ),
      );

      if (!matched) {
        const retryMsg = `**${realFirstName}**, no identifiqué esa sucursal. Por favor selecciona una de las sedes disponibles abajo o dime su nombre (ej. **Independencia**, **Renca** o **Batuco**):`;
        setMessages((prev) => [
          ...prev,
          { role: 'user', text: cleanText },
          {
            role: 'model',
            text: retryMsg,
            actionCard: 'branch_picker',
          },
        ]);
        speakAtlasText(retryMsg, { persona: selectedAgent });
        return;
      }

      handleSelectBranchTarget(matched);
      return;
    }

    if (guidedStep === 'branch_ask_reason') {
      setDraftBranchReason(cleanText);
      setGuidedStep('branch_confirm');

      const confirmQ = `Excelente, **${realFirstName}**. He preparado el resumen de tu **Solicitud de Cambio de Sede**:\n\n• **Sede Actual:** ${currentBranchName}\n• **Nueva Sede de Destino:** ${draftBranchTarget?.Nombre} (${draftBranchTarget?.Comuna})\n• **Plan Activo:** ${currentPlanName}\n• **Motivo y Fecha Estimada:** "${cleanText}"\n\n**¿Estás seguro de que deseas confirmar y registrar este trámite?**`;

      setMessages((prev) => [
        ...prev,
        { role: 'user', text: cleanText },
        {
          role: 'model',
          text: confirmQ,
          actionCard: 'branch_confirm_buttons',
        },
      ]);
      speakAtlasText(
        `Excelente, ${realFirstName}. ¿Estás seguro de que deseas confirmar y registrar este trámite de cambio de sede a ${draftBranchTarget?.Nombre}?`,
        { persona: selectedAgent },
      );
      return;
    }

    if (guidedStep === 'medical_ask_folio') {
      setDraftFolioMedico(cleanText);
      setGuidedStep('medical_ask_days');

      const askDaysQ = `Folio médico **#${cleanText}** registrado, **${realFirstName}**.\n\n**Paso 2 de 4:** ¿Cuántos **días de reposo** indica tu certificado médico? *(Dime o escribe el número de días entre 1 y 180 o selecciona un botón rápido abajo)*:`;

      setMessages((prev) => [
        ...prev,
        { role: 'user', text: cleanText },
        {
          role: 'model',
          text: askDaysQ,
          actionCard: 'medical_days_picker',
        },
      ]);
      speakAtlasText(askDaysQ, { persona: selectedAgent });
      return;
    }

    if (guidedStep === 'medical_ask_days') {
      const numMatch = cleanText.match(/\d+/);
      const parsedDays = numMatch
        ? Math.max(1, Math.min(180, parseInt(numMatch[0], 10)))
        : 15;
      handleSelectMedicalDaysQuick(String(parsedDays));
      return;
    }

    if (guidedStep === 'medical_ask_reason') {
      setDraftJustificativo(cleanText);
      setGuidedStep('medical_ask_file');

      const askFileQ = `Justificativo guardado, **${realFirstName}**.\n\n**Paso 4 de 4:** Para respaldar la solicitud, por favor **adjunta aquí abajo la foto (JPG/PNG) o PDF de tu certificado o examen médico**:`;

      setMessages((prev) => [
        ...prev,
        { role: 'user', text: cleanText },
        {
          role: 'model',
          text: askFileQ,
          actionCard: 'medical_file_uploader',
        },
      ]);
      speakAtlasText(askFileQ, { persona: selectedAgent });
      return;
    }

    const lower = cleanText.toLowerCase();
    if (
      lower.includes('estado de mis solicitudes') ||
      lower.includes('mis tickets')
    ) {
      await fetchUserTickets();
      setActiveView('tickets');
      return;
    }

    const updatedMessages: ChatMessage[] = [
      ...messages,
      { role: 'user', text: cleanText },
    ];
    setMessages(updatedMessages);
    setHasError(false);
    stopAtlasSpeech();
    setLoading(true);

    const payloadBody = JSON.stringify({
      uid,
      userName: realFirstName,
      userEmail,
      message: cleanText,
      history: updatedMessages
        .slice(-7, -1)
        .map((m) => ({ role: m.role, text: m.text })),
      currentPlanName,
      currentBranchName,
      daysRemaining,
      agentPersona: selectedAgent,
    });

    try {
      let res = await apiFetch(`${ATLAS_PYTHON_URL}/membership/atlas-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadBody,
      }).catch(() => null);

      if (!res || !res.ok) {
        res = await apiFetch(`${BACKEND_URL}/membership/atlas-chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadBody,
        });
      }

      if (!res.ok) throw new Error(`Error conectando con ${agentTitle}`);

      const data = await res.json();

      if (data.openPanel === 'branch') {
        const availableTargets = sucursales.filter(
          (b) => b.Nombre.toLowerCase() !== currentBranchName.toLowerCase(),
        );
        const listToUse =
          availableTargets.length > 0 ? availableTargets : sucursales;
        const branchListText = listToUse
          .map((b) => `• **${b.Nombre}** (${b.Comuna} — ${b.Dirección})`)
          .join('\n');

        setDraftBranchTarget(null);
        setDraftBranchReason('');
        setGuidedStep('branch_select_sede');

        const branchPrompt = `Iniciando trámite guiado de **Cambio de Sede**, **${realFirstName}**. Tu sede actual es **${currentBranchName}**.\n\n**Paso 1 de 2:** ¿A cuál sucursal de FrameGym deseas trasladarte?\n\n${branchListText}`;

        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: branchPrompt,
            actionCard: 'branch_picker',
          },
        ]);
        speakAtlasText(
          `Iniciando trámite guiado de Cambio de Sede, ${realFirstName}. ¿A cuál sucursal de FrameGym deseas trasladarte?`,
          { persona: selectedAgent },
        );
        return;
      }

      if (data.openPanel === 'medical') {
        setDraftFolioMedico('');
        setDraftDiasReposo('15');
        setDraftJustificativo('');
        setDraftMedicalFile(null);
        setGuidedStep('medical_ask_folio');

        const medPrompt = `Activando protocolo guiado de **Congelamiento por Lesión Médica**, **${realFirstName}**.\n\n**Paso 1 de 4:** Indícame el **número de folio** de tu certificado o licencia médica *(ej: FOL-948210)*:`;

        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: medPrompt,
            actionCard: 'none',
          },
        ]);
        speakAtlasText(medPrompt, { persona: selectedAgent });
        return;
      }

      const cleanReply = String(
        data.reply || 'Aquí tienes los detalles sobre tu membresía FrameGym.',
      ).replace(/[🔄📍🩺🤝📋⏰⚠️✅]/g, '');

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: cleanReply,
          actionCard: data.actionCard || 'none',
        },
      ]);

      speakAtlasText(cleanReply, {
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
          text: `No pude conectarme con el servidor de ${agentTitle}. Verifica que el servicio esté activo en el puerto 8000 o 3000.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  sendMessageRef.current = sendMessage;

  const renderQueryIcon = (iconType: QuickQueryItem['icon']) => {
    switch (iconType) {
      case 'options':
        return <FiRefreshCw size={13} />;
      case 'branch':
        return <FiMapPin size={13} />;
      case 'medical':
        return <FiActivity size={13} />;
      case 'arrangement':
        return <FiLifeBuoy size={13} />;
      case 'tickets':
        return <FiClipboard size={13} />;
    }
  };

  const renderVolumeIcon = () => {
    if (!voiceEnabled || effectiveVolume <= 0) return <FiVolumeX size={15} />;
    if (effectiveVolume < 0.5) return <FiVolume1 size={15} />;
    return <FiVolume2 size={15} />;
  };

  const isTypingAnyField = isListeningVoice || input.trim().length > 0;
  const isBusy =
    loading ||
    isTranscribingAudio ||
    submittingBranch ||
    submittingMedical ||
    loadingTickets;

  const triggerRobotState: RobotGestureState = isTriggerHovered
    ? 'happy'
    : 'sleeping';

  const headerRobotState: RobotGestureState = hasError
    ? 'error'
    : submittingBranch || submittingMedical
      ? 'working'
      : loading || isTranscribingAudio
        ? 'thinking'
        : loadingTickets
          ? 'searching'
          : isListeningVoice
            ? 'listening'
            : isSpeaking
              ? 'speaking'
              : isTypingAnyField
                ? 'listening'
                : isHappyMoment || isHeaderHovered
                  ? 'happy'
                  : 'idle';

  const resetChat = () => {
    stopVoiceDictation();
    stopAtlasSpeech();
    setHasError(false);
    setActiveView('chat');
    setGuidedStep('none');
    setDraftBranchTarget(null);
    setDraftBranchReason('');
    setDraftFolioMedico('');
    setDraftDiasReposo('15');
    setDraftJustificativo('');
    setDraftMedicalFile(null);
    triggerHappyGesture(2200);
    const resetMsg = isAtenea
      ? `¡Borramos pizarra, **${realFirstName}**! Soy **Atenea** y ya estoy sincronizada con tu membresía **${currentPlanName}**. ¿Qué trámite hacemos ahora?`
      : `Historial reiniciado, **${realFirstName}**. Todos los sistemas de **Atlas** están sincronizados con tu membresía **${currentPlanName}**. ¿En qué trámite trabajamos ahora?`;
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

  const availableBranchButtons = sucursales.filter(
    (b) => b.Nombre.toLowerCase() !== currentBranchName.toLowerCase(),
  );

  return (
    <div
      className="fg-agent-chat"
      data-chat-theme={chatThemeId}
      data-agent={selectedAgent}
      style={{ display: 'contents' }}
    >
      <style>{`
        .atlas-membresia-trigger {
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
        .atlas-membresia-trigger:hover {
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
        .atlas-membresia-trigger:hover .atlas-trigger-aura {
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

        .atlas-expiry-alert-pill {
          position: absolute;
          top: -8px;
          right: -6px;
          z-index: 3;
          background: linear-gradient(135deg, #ef4444 0%, #f59e0b 100%);
          color: var(--fg-text);
          font-size: 0.66rem;
          font-weight: 900;
          padding: 3px 8px;
          border-radius: 999px;
          border: 2px solid var(--fgt-border-050a18);
          box-shadow: 0 4px 12px rgba(239, 68, 68, 0.5);
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          animation: pulseAlert 1.6s infinite;
        }

        @keyframes pulseAlert {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.08); }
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

        .atlas-membresia-window {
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

        .atlas-membresia-window.expanded {
          width: 720px;
          height: 780px;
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

        .atlas-top-single-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 18px;
          background: var(--fgt-bg-060a14);
          border-bottom: 1px solid rgba(59, 130, 246, 0.22);
        }

        .atlas-single-tickets-btn {
          background: linear-gradient(135deg, rgba(251, 191, 36, 0.14) 0%, rgba(245, 158, 11, 0.06) 100%);
          border: 1px solid rgba(251, 191, 36, 0.45);
          color: var(--fg-gold-text);
          border-radius: 11px;
          padding: 8px 16px;
          font-size: 0.78rem;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          transition: all 0.2s ease;
        }
        .atlas-single-tickets-btn:hover {
          background: #fbbf24;
          color: #050a18;
          box-shadow: 0 4px 14px rgba(251, 191, 36, 0.3);
          transform: translateY(-1px);
        }
        .atlas-single-tickets-btn.active {
          background: #fbbf24;
          color: #050a18;
          border-color: var(--fg-gold-text);
          box-shadow: 0 4px 14px rgba(251, 191, 36, 0.35);
        }

        .atlas-membresia-scroll {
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
        .atlas-membresia-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .atlas-membresia-scroll::-webkit-scrollbar-track {
          background: var(--fgt-bg-060913);
          border-radius: 999px;
        }
        .atlas-membresia-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, ${'var(--ac-tone)'} 0%, ${accentColor} 100%);
          border-radius: 999px;
        }

        .atlas-form-card {
          background: linear-gradient(135deg, var(--fgt-bg-162447) 0%, var(--fgt-bg-0b1122) 60%, var(--fgt-bg-05070e) 100%);
          border: 1px solid rgba(59, 130, 246, 0.35);
          border-radius: 18px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          color: var(--fg-text);
          box-shadow: 0 10px 26px var(--fgt-shadow-0-0-0-04);
        }

        .atlas-header-icon-btn {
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
        .atlas-header-icon-btn:hover {
          background: ${'color-mix(in srgb, var(--ac-accent) 16%, transparent)'};
          border-color: ${accentColor};
          color: ${accentColor};
        }

        .atlas-quick-chip {
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 0.74rem;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
          letter-spacing: 0.2px;
        }
        .atlas-quick-chip:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .atlas-quick-chip.chip-amber {
          background: linear-gradient(135deg, rgba(251, 191, 36, 0.16) 0%, rgba(217, 119, 6, 0.08) 100%);
          color: var(--fg-gold-text);
          border: 1px solid rgba(251, 191, 36, 0.45);
        }
        .atlas-quick-chip.chip-amber:hover:not(:disabled) {
          background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%);
          color: #050a18;
          border-color: var(--fg-gold-text);
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(251, 191, 36, 0.35);
        }

        .atlas-quick-chip.chip-cyan {
          background: linear-gradient(135deg, rgba(56, 189, 248, 0.16) 0%, rgba(2, 132, 199, 0.08) 100%);
          color: var(--fgt-text-38bdf8);
          border: 1px solid rgba(56, 189, 248, 0.45);
        }
        .atlas-quick-chip.chip-cyan:hover:not(:disabled) {
          background: linear-gradient(135deg, #38bdf8 0%, #0284c7 100%);
          color: #050a18;
          border-color: var(--fgt-text-38bdf8);
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(56, 189, 248, 0.35);
        }

        .atlas-quick-chip.chip-emerald {
          background: linear-gradient(135deg, rgba(52, 211, 153, 0.16) 0%, rgba(5, 150, 105, 0.08) 100%);
          color: var(--fgt-text-34d399);
          border: 1px solid rgba(52, 211, 153, 0.45);
        }
        .atlas-quick-chip.chip-emerald:hover:not(:disabled) {
          background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
          color: #050a18;
          border-color: var(--fgt-text-34d399);
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(52, 211, 153, 0.35);
        }

        .atlas-quick-chip.chip-violet {
          background: linear-gradient(135deg, rgba(167, 139, 250, 0.18) 0%, rgba(124, 58, 237, 0.08) 100%);
          color: var(--fgt-text-c4b5fd);
          border: 1px solid rgba(167, 139, 250, 0.45);
        }
        .atlas-quick-chip.chip-violet:hover:not(:disabled) {
          background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%);
          color: var(--fg-text);
          border-color: var(--fgt-text-a78bfa);
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(139, 92, 246, 0.4);
        }

        .atlas-quick-chip.chip-rose {
          background: linear-gradient(135deg, rgba(244, 114, 182, 0.16) 0%, rgba(219, 39, 119, 0.08) 100%);
          color: var(--fgt-text-f472b6);
          border: 1px solid rgba(244, 114, 182, 0.45);
        }
        .atlas-quick-chip.chip-rose:hover:not(:disabled) {
          background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%);
          color: #050a18;
          border-color: var(--fgt-text-f472b6);
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(244, 114, 182, 0.35);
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
          className="atlas-membresia-trigger"
          data-tour="agente-chat"
          title={`${agentTitle} está descansando — Haz clic para abrir`}
        >
          <span className="atlas-trigger-aura" aria-hidden="true" />
          <span className="atlas-trigger-ring" aria-hidden="true" />
          {isExpiringSoon && (
            <span className="atlas-expiry-alert-pill">
              <FiClock size={11} />
              <span>{daysRemaining}d</span>
            </span>
          )}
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
        <div
          className={`atlas-membresia-window ${isExpanded ? 'expanded' : ''}`}
        >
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
                className="ac-head-robot"
                onMouseEnter={() => setIsHeaderHovered(true)}
                onMouseLeave={() => setIsHeaderHovered(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  filter: `drop-shadow(0 4px 10px ${'color-mix(in srgb, var(--ac-tone) 35%, transparent)'})`,
                }}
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
                        : isBusy || isExpiringSoon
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
                  ) : submittingMedical ? (
                    <>
                      <FiClock size={12} />
                      <span>Trabajando: Subiendo documento médico...</span>
                    </>
                  ) : submittingBranch ? (
                    <>
                      <FiClock size={12} />
                      <span>Trabajando: Registrando cambio de sede...</span>
                    </>
                  ) : loadingTickets ? (
                    <>
                      <FiClock size={12} />
                      <span>Buscando tus tickets de membresía...</span>
                    </>
                  ) : loading ? (
                    <>
                      <FiClock size={12} />
                      <span>
                        Verificando estado de membresía en tiempo real...
                      </span>
                    </>
                  ) : isSpeaking ? (
                    <>
                      <FiVolume2 size={12} />
                      <span>
                        {agentTitle} hablando con {realFirstName}...
                      </span>
                    </>
                  ) : isTypingAnyField ? (
                    <>
                      <FiCheckCircle size={12} />
                      <span>Escuchando a {realFirstName}...</span>
                    </>
                  ) : isExpiringSoon ? (
                    <>
                      <FiAlertTriangle size={12} />
                      <span>Tu plan vence en {daysRemaining} día(s)</span>
                    </>
                  ) : (
                    <>
                      <FiCheckCircle size={12} />
                      <span>Membresía en vivo</span>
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
                  className="atlas-header-icon-btn"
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
                className="atlas-header-icon-btn"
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
                className="atlas-header-icon-btn ac-expand-btn"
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
                className="atlas-header-icon-btn"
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
                title={`Cerrar ventana (${agentTitle} pasará a modo descanso)`}
                className="atlas-header-icon-btn"
              >
                <FiX size={18} />
              </button>
            </div>
          </div>

          <div className="atlas-top-single-bar">
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                color: 'var(--fg-text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {activeView === 'tickets' ? (
                <>
                  <FiClipboard size={13} color={accentText} />
                  <span>Historial exclusivo de trámites de Membresía</span>
                </>
              ) : guidedStep !== 'none' ? (
                <>
                  <FiActivity size={13} color="var(--fgt-text-38bdf8)" />
                  <span style={{ color: 'var(--fgt-text-38bdf8)' }}>
                    Trámite asistido en curso con {agentTitle}...
                  </span>
                </>
              ) : (
                <>
                  <FiMessageSquare size={13} color={accentText} />
                  <span>Asistencia directa en el chat</span>
                </>
              )}
            </span>

            <button
              type="button"
              className={`atlas-single-tickets-btn ${
                activeView === 'tickets' ? 'active' : ''
              }`}
              onClick={() => {
                if (activeView === 'tickets') {
                  setActiveView('chat');
                } else {
                  fetchUserTickets();
                  setActiveView('tickets');
                }
              }}
            >
              {activeView === 'tickets' ? (
                <>
                  <FiArrowLeft size={14} />
                  <span>Volver al Chat</span>
                </>
              ) : (
                <>
                  <FiClipboard size={14} />
                  <span>Mis Tickets</span>
                </>
              )}
            </button>
          </div>

          <div className="atlas-membresia-scroll">
            {activeView === 'chat' && (
              <>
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

                          {isBot && msg.actionCard === 'renew_Shortcut' && (
                            <div
                              style={{
                                marginTop: 12,
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 8,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (onTriggerRenew) onTriggerRenew();
                                }}
                                style={{
                                  background: '#fbbf24',
                                  color: '#050a18',
                                  border: 'none',
                                  borderRadius: 50,
                                  padding: '8px 14px',
                                  fontSize: '0.76rem',
                                  fontWeight: 900,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <FiZap size={13} />
                                <span>Renovar Ahora con Webpay</span>
                              </button>
                              <button
                                type="button"
                                onClick={startGuidedMedicalFlow}
                                style={{
                                  background: 'rgba(52, 211, 153, 0.18)',
                                  color: 'var(--fgt-text-34d399)',
                                  border: '1px solid rgba(52, 211, 153, 0.45)',
                                  borderRadius: 50,
                                  padding: '8px 14px',
                                  fontSize: '0.76rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <FiActivity size={13} />
                                <span>Congelar por Lesión</span>
                              </button>
                            </div>
                          )}

                          {isBot &&
                            msg.actionCard === 'branch_picker' &&
                            !msg.resolved && (
                              <div
                                style={{
                                  marginTop: 12,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 8,
                                }}
                              >
                                {(availableBranchButtons.length > 0
                                  ? availableBranchButtons
                                  : sucursales
                                ).map((b) => (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => handleSelectBranchTarget(b)}
                                    style={{
                                      background: 'rgba(56, 189, 248, 0.14)',
                                      color: 'var(--fgt-text-38bdf8)',
                                      border:
                                        '1px solid rgba(56, 189, 248, 0.4)',
                                      borderRadius: 12,
                                      padding: '10px 14px',
                                      fontSize: '0.78rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      textAlign: 'left',
                                    }}
                                  >
                                    <span
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 7,
                                      }}
                                    >
                                      <FiMapPin size={14} />
                                      <span>
                                        {b.Nombre} — {b.Comuna}
                                      </span>
                                    </span>
                                    <span
                                      style={{
                                        fontSize: '0.68rem',
                                        color: 'var(--fg-text-soft)',
                                      }}
                                    >
                                      Elegir sede →
                                    </span>
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={handleCancelGuidedFlow}
                                  style={{
                                    alignSelf: 'flex-start',
                                    background: 'rgba(239, 68, 68, 0.14)',
                                    color: 'var(--fgt-text-f87171)',
                                    border: '1px solid rgba(239, 68, 68, 0.35)',
                                    borderRadius: 999,
                                    padding: '6px 12px',
                                    fontSize: '0.72rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                  }}
                                >
                                  <FiSlash size={12} />
                                  <span>Cancelar trámite</span>
                                </button>
                              </div>
                            )}

                          {isBot &&
                            msg.actionCard === 'branch_confirm_buttons' &&
                            !msg.resolved && (
                              <div
                                style={{
                                  marginTop: 14,
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 10,
                                }}
                              >
                                <button
                                  type="button"
                                  disabled={submittingBranch}
                                  onClick={handleConfirmBranchTicket}
                                  style={{
                                    background:
                                      'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                    color: 'var(--fg-text)',
                                    border: 'none',
                                    borderRadius: 999,
                                    padding: '9px 16px',
                                    fontSize: '0.78rem',
                                    fontWeight: 900,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    boxShadow:
                                      '0 6px 16px rgba(16, 185, 129, 0.35)',
                                  }}
                                >
                                  <FiCheck size={14} />
                                  <span>
                                    {submittingBranch
                                      ? 'Confirmando...'
                                      : 'Confirmar Trámite'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={submittingBranch}
                                  onClick={handleCancelGuidedFlow}
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.16)',
                                    color: 'var(--fgt-text-f87171)',
                                    border: '1px solid rgba(239, 68, 68, 0.45)',
                                    borderRadius: 999,
                                    padding: '9px 16px',
                                    fontSize: '0.78rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                  }}
                                >
                                  <FiSlash size={14} />
                                  <span>Cancelar Trámite</span>
                                </button>
                              </div>
                            )}

                          {isBot &&
                            msg.actionCard === 'medical_days_picker' &&
                            !msg.resolved && (
                              <div
                                style={{
                                  marginTop: 12,
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                }}
                              >
                                {['7', '15', '30', '45', '60'].map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() =>
                                      handleSelectMedicalDaysQuick(d)
                                    }
                                    style={{
                                      background: 'rgba(52, 211, 153, 0.16)',
                                      color: 'var(--fgt-text-34d399)',
                                      border:
                                        '1px solid rgba(52, 211, 153, 0.45)',
                                      borderRadius: 999,
                                      padding: '7px 14px',
                                      fontSize: '0.76rem',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {d} días
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={handleCancelGuidedFlow}
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.14)',
                                    color: 'var(--fgt-text-f87171)',
                                    border: '1px solid rgba(239, 68, 68, 0.35)',
                                    borderRadius: 999,
                                    padding: '7px 12px',
                                    fontSize: '0.72rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Cancelar
                                </button>
                              </div>
                            )}

                          {isBot &&
                            msg.actionCard === 'medical_file_uploader' &&
                            !msg.resolved && (
                              <div
                                style={{
                                  marginTop: 12,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 10,
                                }}
                              >
                                <label
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 10,
                                    padding: '13px 16px',
                                    borderRadius: 12,
                                    border:
                                      '1px dashed rgba(52, 211, 153, 0.6)',
                                    background: 'rgba(52, 211, 153, 0.1)',
                                    color: 'var(--fgt-text-34d399)',
                                    fontSize: '0.82rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  <FiUpload size={16} />
                                  <span>
                                    Seleccionar Foto (JPG/PNG) o PDF Médico
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf,application/pdf"
                                    style={{ display: 'none' }}
                                    onChange={(e) =>
                                      handleMedicalFileSelected(
                                        e.target.files && e.target.files[0]
                                          ? e.target.files[0]
                                          : null,
                                      )
                                    }
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={handleCancelGuidedFlow}
                                  style={{
                                    alignSelf: 'flex-start',
                                    background: 'rgba(239, 68, 68, 0.14)',
                                    color: 'var(--fgt-text-f87171)',
                                    border: '1px solid rgba(239, 68, 68, 0.35)',
                                    borderRadius: 999,
                                    padding: '6px 12px',
                                    fontSize: '0.72rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                  }}
                                >
                                  <FiSlash size={12} />
                                  <span>Cancelar trámite</span>
                                </button>
                              </div>
                            )}

                          {isBot &&
                            msg.actionCard === 'medical_confirm_buttons' &&
                            !msg.resolved && (
                              <div
                                style={{
                                  marginTop: 14,
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 10,
                                }}
                              >
                                <button
                                  type="button"
                                  disabled={submittingMedical}
                                  onClick={handleConfirmMedicalTicket}
                                  style={{
                                    background:
                                      'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                    color: 'var(--fg-text)',
                                    border: 'none',
                                    borderRadius: 999,
                                    padding: '9px 16px',
                                    fontSize: '0.78rem',
                                    fontWeight: 900,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    boxShadow:
                                      '0 6px 16px rgba(16, 185, 129, 0.35)',
                                  }}
                                >
                                  <FiCheck size={14} />
                                  <span>
                                    {submittingMedical
                                      ? 'Subiendo y Confirmando...'
                                      : 'Confirmar Trámite'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={submittingMedical}
                                  onClick={handleCancelGuidedFlow}
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.16)',
                                    color: 'var(--fgt-text-f87171)',
                                    border: '1px solid rgba(239, 68, 68, 0.45)',
                                    borderRadius: 999,
                                    padding: '9px 16px',
                                    fontSize: '0.78rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                  }}
                                >
                                  <FiSlash size={14} />
                                  <span>Cancelar Trámite</span>
                                </button>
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
                  <SpeakingPill
                    agentTitle={agentTitle}
                    onStop={stopAtlasSpeech}
                  />
                )}
                <div ref={messagesEndRef} />
              </>
            )}

            {activeView === 'tickets' && (
              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong
                    style={{
                      fontSize: '0.92rem',
                      color: accentText,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <FiClipboard size={15} />
                    <span>Mis Tickets de Membresía ({myTickets.length})</span>
                  </strong>
                  <button
                    type="button"
                    onClick={fetchUserTickets}
                    style={{
                      background: 'var(--fgt-bg-255-255-255-006)',
                      border: '1px solid var(--fgt-border-255-255-255-01)',
                      borderRadius: 8,
                      padding: '5px 10px',
                      color: 'var(--fg-text-soft)',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <FiRefreshCw size={12} />
                    <span>Actualizar</span>
                  </button>
                </div>

                {loadingTickets ? (
                  <p
                    style={{
                      color: 'var(--fg-text-muted)',
                      fontSize: '0.85rem',
                    }}
                  >
                    Cargando tus tickets de membresía...
                  </p>
                ) : myTickets.length === 0 ? (
                  <div
                    className="atlas-form-card"
                    style={{ textAlign: 'center', padding: '28px 20px' }}
                  >
                    <FiShield
                      size={28}
                      color={accentText}
                      style={{ margin: '0 auto' }}
                    />
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.85rem',
                        color: 'var(--fg-text-muted)',
                      }}
                    >
                      No tienes tickets de cambio de sede, congelamiento médico
                      ni arreglos de membresía registrados.
                    </p>
                  </div>
                ) : (
                  myTickets.map((tk) => (
                    <div
                      key={tk.id}
                      className="atlas-form-card"
                      style={{ gap: 8, padding: '16px' }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 900,
                            padding: '4px 10px',
                            borderRadius: 999,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            background:
                              tk.estadoTicket === 'RESUELTO_ONLINE'
                                ? 'var(--fgt-text-16-185-129-02)'
                                : tk.estadoTicket === 'CITADO_SEDE'
                                  ? 'var(--fgt-text-59-130-246-022)'
                                  : tk.estadoTicket === 'EN_TRAMITE'
                                    ? 'var(--fgt-text-251-191-36-02)'
                                    : 'var(--fgt-text-148-163-184-02)',
                            color:
                              tk.estadoTicket === 'RESUELTO_ONLINE'
                                ? 'var(--fgt-text-34d399)'
                                : tk.estadoTicket === 'CITADO_SEDE'
                                  ? 'var(--fgt-text-60a5fa)'
                                  : tk.estadoTicket === 'EN_TRAMITE'
                                    ? 'var(--fg-gold-text)'
                                    : 'var(--fg-text-soft)',
                          }}
                        >
                          {tk.estadoTicket === 'RESUELTO_ONLINE' ? (
                            <>
                              <FiCheckCircle size={12} />
                              <span>CONCRETADO ONLINE</span>
                            </>
                          ) : tk.estadoTicket === 'CITADO_SEDE' ? (
                            <>
                              <FiMapPin size={12} />
                              <span>ASISTIR A SEDE</span>
                            </>
                          ) : tk.estadoTicket === 'EN_TRAMITE' ? (
                            <>
                              <FiClock size={12} />
                              <span>EN TRÁMITE</span>
                            </>
                          ) : (
                            <>
                              <FiAlertCircle size={12} />
                              <span>PENDIENTE REVISIÓN</span>
                            </>
                          )}
                        </span>
                        <small
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--fg-text-muted)',
                          }}
                        >
                          {tk.tipo}
                        </small>
                      </div>

                      <strong
                        style={{ fontSize: '0.92rem', color: 'var(--fg-text)' }}
                      >
                        {tk.titulo}
                      </strong>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.82rem',
                          color: 'var(--fg-text-soft)',
                          lineHeight: 1.45,
                        }}
                      >
                        {tk.descripcion}
                      </p>

                      {tk.respuesta && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: '10px 12px',
                            borderRadius: 10,
                            background: 'rgba(16, 185, 129, 0.1)',
                            borderLeft: '3px solid #34d399',
                            fontSize: '0.8rem',
                            color: 'var(--fg-text-2)',
                          }}
                        >
                          <strong
                            style={{
                              color: 'var(--fgt-text-34d399)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                              marginBottom: '3px',
                            }}
                          >
                            <FiCheckCircle size={13} />
                            <span>Respuesta Administración FrameGym:</span>
                          </strong>
                          {tk.respuesta}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {activeView === 'chat' && (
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
                  disabled={loading || submittingBranch || submittingMedical}
                  className={`atlas-quick-chip ${q.themeClass}`}
                  onClick={() => {
                    if (q.id === 'branch') {
                      startGuidedBranchFlow();
                    } else if (q.id === 'medical') {
                      startGuidedMedicalFlow();
                    } else if (
                      q.id === 'arrangement' &&
                      onTriggerArrangementModal
                    ) {
                      onTriggerArrangementModal();
                    } else if (q.id === 'tickets') {
                      fetchUserTickets();
                      setActiveView('tickets');
                    } else {
                      setGuidedStep('none');
                      sendMessage(q.text);
                    }
                  }}
                >
                  {renderQueryIcon(q.icon)}
                  <span>{q.label}</span>
                </button>
              ))}
            </div>
          )}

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
                className="fg-chat-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  guidedStep === 'branch_ask_reason'
                    ? `Escribe o manda un audio con el motivo de traslado...`
                    : guidedStep === 'medical_ask_folio'
                      ? `Escribe o manda un audio con el folio médico (ej: FOL-948210)...`
                      : guidedStep === 'medical_ask_days'
                        ? `Escribe o manda un audio con los días de reposo (ej: 15)...`
                        : guidedStep === 'medical_ask_reason'
                          ? `Escribe o manda un audio con el diagnóstico de la lesión...`
                          : `Escribe o presiona el micrófono para hablar con ${agentTitle}, ${realFirstName}...`
                }
                style={{
                  flex: 1,
                  background: 'var(--ac-input-bg)',
                  border: '1px solid var(--ac-input-border)',
                  borderRadius: 50,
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
    </div>
  );
}
