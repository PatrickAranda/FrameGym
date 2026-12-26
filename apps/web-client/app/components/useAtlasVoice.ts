'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

const ATLAS_PYTHON_URL =
  process.env.NEXT_PUBLIC_ATLAS_URL || 'http://localhost:8000';

export type AgentPersona = 'atlas' | 'atenea';

export const AGENT_STORAGE_KEY = 'framegym_selected_agent';
export const VOLUME_STORAGE_KEY = 'framegym_agent_volume';
export const MUTE_STORAGE_KEY = 'framegym_agent_muted';
export const AGENT_CHANGE_EVENT = 'framegym-agent-persona-change';

export function getStoredAgentPersona(): AgentPersona {
  if (typeof window === 'undefined') return 'atlas';
  try {
    const saved = window.localStorage.getItem(AGENT_STORAGE_KEY);
    return saved === 'atenea' ? 'atenea' : 'atlas';
  } catch {
    return 'atlas';
  }
}

export function saveStoredAgentPersona(persona: AgentPersona): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AGENT_STORAGE_KEY, persona);
    window.dispatchEvent(
      new CustomEvent<AgentPersona>(AGENT_CHANGE_EVENT, { detail: persona }),
    );
  } catch {}
}

export interface InstantSpeechOptions {
  persona?: AgentPersona;
  audioBase64?: string;
  remainingSpeechText?: string;
}

interface VoiceProfileConfig {
  voice: string;
  rate: string;
  pitch: string;
  fallbackLang: string;
  fallbackRate: number;
  fallbackPitch: number;
}

const VOICE_PROFILES: Record<AgentPersona, VoiceProfileConfig> = {
  atlas: {
    voice: 'es-CL-LorenzoNeural',
    rate: '+16%',
    pitch: '+0Hz',
    fallbackLang: 'es-CL',
    fallbackRate: 1.14,
    fallbackPitch: 1.0,
  },
  atenea: {
    voice: 'es-CL-CatalinaNeural',
    rate: '+16%',
    pitch: '+2Hz',
    fallbackLang: 'es-CL',
    fallbackRate: 1.15,
    fallbackPitch: 1.06,
  },
};

export function formatPhoneticTextForSpeech(rawText: string): string {
  return (rawText || '')
    // Eliminar todos los emojis, banderas, pictogramas, flechas y selectores Unicode
    .replace(
      /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u200D\uFE0E\uFE0F\u20E3\u2190-\u21FF\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF]/gu,
      ' ',
    )
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/[#*_`~>•—–]/g, ' ')
    .replace(/×/g, ' por ')
    .replace(/\bFrame\s*Gym\b/gi, 'Freim Yim')
    .replace(/\bFrameGym\b/gi, 'Freim Yim')
    .replace(/\bFrame\b/gi, 'Freim')
    .replace(/\bWikiMuscle\b/gi, 'Güiki Máscol')
    .replace(/\bWebpay\s*Plus\b/gi, 'Güeb pei Plus')
    .replace(/\bWebpay\b/gi, 'Güeb pei')
    .replace(/\bBlueExpress\b/gi, 'Blu Exprés')
    .replace(/\bUpgrade\b/gi, 'ápgreid')
    .replace(/\bDowngrade\b/gi, 'dáungreid')
    .replace(/\bFull\s*Body\b/gi, 'Ful Bodi')
    .replace(/\bUpper\s*\/?\s*Lower\b/gi, 'Áper Lóuer')
    .replace(/\bPush\s*\/?\s*Pull\s*\/?\s*Legs\b/gi, 'Push Pul Legs')
    .replace(/\bStraps\b/gi, 'estraps')
    .replace(/\bWhey\b/gi, 'güey')
    .replace(/\$(\d[\d.,]*)\s*CLP\b/gi, '$1 pesos')
    .replace(/\bCLP\b/g, 'pesos')
    .replace(/\(([^)]+)\)/g, '$1')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoFastSpeechChunks(text: string): string[] {
  const clean = formatPhoneticTextForSpeech(text);
  if (!clean) return [];

  const rawSentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSentences.length <= 1) return [clean];

  const firstChunk = rawSentences[0];
  const restChunk = rawSentences.slice(1).join(' ');
  return restChunk ? [firstChunk, restChunk] : [firstChunk];
}

export interface UseAtlasVoiceOptions {
  agentPersona?: AgentPersona;
  onLiveTranscriptChange?: (text: string) => void;
  onFinalTranscriptReady: (text: string) => void;
}

const DEFAULT_BARS = [
  16, 22, 32, 24, 42, 54, 38, 62, 48, 70, 70, 48, 62, 38, 54, 42, 24, 32, 22,
  16,
];

export function useAtlasVoice({
  agentPersona = 'atlas',
  onLiveTranscriptChange,
  onFinalTranscriptReady,
}: UseAtlasVoiceOptions) {
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [audioLevels, setAudioLevels] = useState<number[]>(DEFAULT_BARS);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [volume, setVolumeState] = useState(1);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const voiceEnabledRef = useRef(true);
  const volumeRef = useRef(1);
  const lastNonZeroVolumeRef = useRef(1);
  const agentPersonaRef = useRef<AgentPersona>(agentPersona);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const speechSessionIdRef = useRef<number>(0);
  const speakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    agentPersonaRef.current = agentPersona;
  }, [agentPersona]);

  // Cargar volumen y estado de muteo persistidos en localStorage al montar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedVolRaw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
      if (savedVolRaw !== null) {
        const parsedVol = parseFloat(savedVolRaw);
        if (!Number.isNaN(parsedVol)) {
          const clamped = Math.max(0, Math.min(1, parsedVol));
          setVolumeState(clamped);
          volumeRef.current = clamped;
          if (clamped > 0) {
            lastNonZeroVolumeRef.current = clamped;
          }
        }
      }

      const savedMuted = window.localStorage.getItem(MUTE_STORAGE_KEY);
      if (savedMuted === 'true') {
        setVoiceEnabled(false);
        voiceEnabledRef.current = false;
      } else if (savedMuted === 'false') {
        setVoiceEnabled(true);
        voiceEnabledRef.current = true;
      }
    } catch {}
  }, []);

  const stopAtlasSpeech = useCallback(() => {
    speechSessionIdRef.current += 1;
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
      } catch {}
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (speakingTimerRef.current) {
      clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (phoneticText: string, persona: AgentPersona) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(true);
        speakingTimerRef.current = setTimeout(() => setIsSpeaking(false), 2400);
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const profile = VOICE_PROFILES[persona];
        const utterance = new SpeechSynthesisUtterance(phoneticText);
        utterance.lang = profile.fallbackLang;
        utterance.rate = profile.fallbackRate;
        utterance.pitch = profile.fallbackPitch;
        utterance.volume = voiceEnabledRef.current
          ? Math.max(0, Math.min(1, volumeRef.current))
          : 0;

        const voices = window.speechSynthesis.getVoices();
        const clVoices = voices.filter(
          (v) => v.lang.toLowerCase() === 'es-cl',
        );
        const esVoices = voices.filter((v) =>
          v.lang.toLowerCase().startsWith('es'),
        );

        const bestVoice =
          persona === 'atenea'
            ? clVoices.find((v) => /catalina|female|woman/i.test(v.name)) ||
              clVoices[0] ||
              esVoices.find((v) =>
                /catalina|dalia|salome|paulina|elvira|helena|sabina|laura|monica|female|woman/i.test(
                  v.name,
                ),
              ) ||
              esVoices.find((v) =>
                /natural|online|neural|google/i.test(v.name),
              ) ||
              esVoices[0]
            : clVoices.find((v) => /lorenzo|male/i.test(v.name)) ||
              clVoices[0] ||
              esVoices.find((v) =>
                /lorenzo|jorge|gonzalo|tomas|alonso|alvaro|male/i.test(v.name),
              ) ||
              esVoices.find((v) =>
                /natural|online|neural|google/i.test(v.name),
              ) ||
              esVoices[0];

        if (bestVoice) {
          utterance.voice = bestVoice;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [],
  );

  const fetchTtsAudioBase64 = useCallback(
    async (chunkText: string, persona: AgentPersona): Promise<string> => {
      const profile = VOICE_PROFILES[persona];
      const res = await fetch(`${ATLAS_PYTHON_URL}/atlas/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: chunkText,
          voice: profile.voice,
          rate: profile.rate,
          pitch: profile.pitch,
          agentPersona: persona,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        return String(data.audioBase64 || '');
      }
      return '';
    },
    [],
  );

  const playAudioB64 = useCallback(async (b64: string): Promise<void> => {
    await new Promise<void>((resolve) => {
      const audio = new Audio(b64);
      audio.volume = voiceEnabledRef.current
        ? Math.max(0, Math.min(1, volumeRef.current))
        : 0;
      audioPlayerRef.current = audio;
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.play().catch(() => resolve());
    });
  }, []);

  const speakAtlasText = useCallback(
    async (rawText: string, options?: InstantSpeechOptions | AgentPersona) => {
      stopAtlasSpeech();
      const currentSession = speechSessionIdRef.current;

      const resolvedOpts: InstantSpeechOptions =
        typeof options === 'string' ? { persona: options } : options || {};
      const activePersona: AgentPersona =
        resolvedOpts.persona || agentPersonaRef.current;

      const phoneticFull = formatPhoneticTextForSpeech(rawText);
      if (!phoneticFull && !resolvedOpts.audioBase64) return;

      if (!voiceEnabledRef.current || volumeRef.current <= 0) {
        setIsSpeaking(true);
        speakingTimerRef.current = setTimeout(() => setIsSpeaking(false), 2200);
        return;
      }

      try {
        if (resolvedOpts.audioBase64) {
          const restClean = resolvedOpts.remainingSpeechText
            ? formatPhoneticTextForSpeech(resolvedOpts.remainingSpeechText)
            : '';

          const restPromise = restClean
            ? fetchTtsAudioBase64(restClean, activePersona).catch(() => '')
            : Promise.resolve('');

          setIsSpeaking(true);
          await playAudioB64(resolvedOpts.audioBase64);

          if (currentSession === speechSessionIdRef.current && restClean) {
            const restB64 = await restPromise;
            if (restB64 && currentSession === speechSessionIdRef.current) {
              await playAudioB64(restB64);
            }
          }

          if (currentSession === speechSessionIdRef.current) {
            setIsSpeaking(false);
          }
          return;
        }

        const chunks = splitIntoFastSpeechChunks(rawText);
        if (chunks.length === 0) return;

        const audioPromises = chunks.map((c) =>
          fetchTtsAudioBase64(c, activePersona).catch(() => ''),
        );

        const firstAudioB64 = await audioPromises[0];
        if (currentSession !== speechSessionIdRef.current) return;

        if (!firstAudioB64) {
          speakWithBrowserFallback(phoneticFull, activePersona);
          return;
        }

        setIsSpeaking(true);

        for (let i = 0; i < audioPromises.length; i++) {
          if (currentSession !== speechSessionIdRef.current) break;
          const b64 = i === 0 ? firstAudioB64 : await audioPromises[i];
          if (!b64 || currentSession !== speechSessionIdRef.current) break;
          await playAudioB64(b64);
        }

        if (currentSession === speechSessionIdRef.current) {
          setIsSpeaking(false);
        }
      } catch {
        if (currentSession === speechSessionIdRef.current) {
          speakWithBrowserFallback(phoneticFull, activePersona);
        }
      }
    },
    [
      stopAtlasSpeech,
      fetchTtsAudioBase64,
      playAudioB64,
      speakWithBrowserFallback,
    ],
  );

  const setVoiceVolume = useCallback(
    (nextLevel: number) => {
      const clamped = Math.max(0, Math.min(1, Number(nextLevel) || 0));
      setVolumeState(clamped);
      volumeRef.current = clamped;

      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
        if (!voiceEnabledRef.current) {
          setVoiceEnabled(true);
          voiceEnabledRef.current = true;
        }
      } else {
        setVoiceEnabled(false);
        voiceEnabledRef.current = false;
      }

      if (audioPlayerRef.current) {
        try {
          audioPlayerRef.current.volume = clamped;
        } catch {}
      }

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
          window.localStorage.setItem(
            MUTE_STORAGE_KEY,
            clamped <= 0 ? 'true' : 'false',
          );
        } catch {}
      }
    },
    [],
  );

  const toggleVoiceOutput = useCallback(() => {
    const nextVal = !voiceEnabledRef.current;
    setVoiceEnabled(nextVal);
    voiceEnabledRef.current = nextVal;

    if (!nextVal) {
      stopAtlasSpeech();
    } else if (volumeRef.current <= 0) {
      const restored =
        lastNonZeroVolumeRef.current > 0 ? lastNonZeroVolumeRef.current : 0.8;
      setVolumeState(restored);
      volumeRef.current = restored;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(VOLUME_STORAGE_KEY, String(restored));
        } catch {}
      }
    }

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          MUTE_STORAGE_KEY,
          nextVal ? 'false' : 'true',
        );
      } catch {}
    }
  }, [stopAtlasSpeech]);

  const cleanupAudioResources = useCallback(() => {
    if (silenceIntervalRef.current) {
      clearInterval(silenceIntervalRef.current);
      silenceIntervalRef.current = null;
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevels(DEFAULT_BARS);
    setRecordingSeconds(0);
  }, []);

  const stopVoiceDictation = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    } else {
      cleanupAudioResources();
    }
    setIsListeningVoice(false);
  }, [cleanupAudioResources]);

  const transcribeBlob = async (blob: Blob): Promise<string> => {
    if (blob.size < 650) return '';
    const base64Audio = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    const res = await fetch(`${ATLAS_PYTHON_URL}/atlas/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64: base64Audio,
        mimeType: blob.type || 'audio/webm',
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return String(data.text || '').trim();
    }
    return '';
  };

  const toggleVoiceDictation = useCallback(async () => {
    if (typeof window === 'undefined') return;

    if (isListeningVoice) {
      stopVoiceDictation();
      return;
    }

    stopAtlasSpeech();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Tu navegador no permite acceso al micrófono.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        cleanupAudioResources();
        setIsListeningVoice(false);

        const finalBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (finalBlob.size < 650) return;

        setIsTranscribingAudio(true);
        try {
          const finalText = await transcribeBlob(finalBlob);
          const cleanFinal = finalText.trim();
          setIsTranscribingAudio(false);
          if (cleanFinal) {
            if (onLiveTranscriptChange) onLiveTranscriptChange(cleanFinal);
            onFinalTranscriptReady(cleanFinal);
          }
        } catch {
          setIsTranscribingAudio(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListeningVoice(true);
      setRecordingSeconds(0);

      durationIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      const AudioCtx =
        window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let hasSpoken = false;
        let silenceStart = Date.now();
        const recordStart = Date.now();

        silenceIntervalRef.current = setInterval(() => {
          if (recorder.state !== 'recording') return;

          analyser.getByteFrequencyData(dataArray);
          const avgVolume =
            dataArray.reduce((sum, val) => sum + val, 0) / dataArray.length;

          const halfCount = 10;
          const halfBars: number[] = [];
          for (let i = 0; i < halfCount; i++) {
            const rawVal = dataArray[i % dataArray.length] || 0;
            const centerWeight = 0.65 + (i / halfCount) * 0.65;
            const scaled = Math.max(
              14,
              Math.min(
                100,
                Math.round((rawVal / 255) * 100 * 1.35 * centerWeight),
              ),
            );
            halfBars.push(scaled);
          }
          setAudioLevels([...halfBars, ...[...halfBars].reverse()]);

          if (avgVolume > 13) {
            hasSpoken = true;
            silenceStart = Date.now();
          } else if (hasSpoken && Date.now() - silenceStart > 750) {
            stopVoiceDictation();
          } else if (!hasSpoken && Date.now() - recordStart > 6500) {
            stopVoiceDictation();
          }
        }, 70);
      }
    } catch {
      cleanupAudioResources();
      setIsListeningVoice(false);
    }
  }, [
    isListeningVoice,
    stopVoiceDictation,
    stopAtlasSpeech,
    cleanupAudioResources,
    onLiveTranscriptChange,
    onFinalTranscriptReady,
  ]);

  useEffect(() => {
    return () => {
      cleanupAudioResources();
      stopAtlasSpeech();
    };
  }, [cleanupAudioResources, stopAtlasSpeech]);

  return {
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
  };
}