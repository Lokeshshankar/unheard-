import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Hand,
  HeartHandshake,
  Info,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { describeMicrophoneError } from '../audio/livePcmAudio';
import { useComfort } from '../context/ComfortContext';
import {
  CompanionApiError,
  CompanionTurnPayload,
  ListeningMode,
  fetchCompanionHealth,
  sendCompanionChat,
} from '../services/companionApi';
import {
  CompanionOrbController,
  CompanionOrbStatus,
  createVoiceCompanionOrbScene,
} from '../three/voiceCompanionOrbScene';
import { ViewportThreeCanvas } from './ViewportThreeCanvas';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  via: 'voice' | 'text';
  timestamp: string;
  failed?: boolean;
}

interface AiVoiceCompanionProps {
  moodContext?: string | null;
  onTalkToHuman: () => void;
  onCrisisResourcesClick?: () => void;
}

const STARTER_PROMPTS = [
  "I've had a heavy day and just want to talk",
  'Help me slow down—my mind feels overwhelmed',
  'Tell me something calming or lighthearted',
  "Let's have a casual chat about my day",
] as const;

const LISTENING_MODE_OPTIONS: ReadonlyArray<{
  id: ListeningMode;
  label: string;
  description: string;
}> = [
  {
    id: 'just_listen',
    label: 'Just listen',
    description: 'Reflects and asks gentle questions—no advice unless asked',
  },
  {
    id: 'untangle',
    label: 'Help me untangle this',
    description: 'Helps sort thoughts with one gentle question at a time',
  },
  {
    id: 'next_step',
    label: 'One small next step',
    description: 'Considers one practical, manageable step without pressure',
  },
];

const ERROR_CATEGORY_TITLES: Record<CompanionErrorKind, string> = {
  mic_denied: 'Microphone Permission',
  audio_capture: 'Microphone Audio Unavailable',
  unsupported_recognition: 'Browser Speech Input Unsupported',
  speech_network: 'Browser Speech Service Error',
  gemini_quota: 'AI Quota / Rate Limit Reached',
  gemini_busy: 'AI Service Temporarily Busy',
  gemini_error: 'AI Service Unavailable',
};

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

type VoiceSessionPhase = 'idle' | 'requesting_mic' | 'active' | 'paused' | 'error';

type CompanionErrorKind =
  | 'mic_denied'
  | 'unsupported_recognition'
  | 'speech_network'
  | 'audio_capture'
  | 'gemini_quota'
  | 'gemini_busy'
  | 'gemini_error';

const STATUS_META: Record<
  CompanionOrbStatus,
  { label: string; hint: string; dotClass: string }
> = {
  idle: {
    label: 'Ready',
    hint: 'Press Start Conversation to speak, or type anything below.',
    dotClass: 'bg-[#E9D5FF]',
  },
  requesting_mic: {
    label: 'Requesting microphone',
    hint: 'Allow microphone access in your browser prompt to start voice conversation.',
    dotClass: 'bg-[#FFC66D]',
  },
  listening: {
    label: 'Listening',
    hint: 'Speak naturally—your message sends once your phrase finishes.',
    dotClass: 'bg-[#FFC66D]',
  },
  processing: {
    label: 'Processing',
    hint: 'Sending your message to the AI companion and waiting for a reply...',
    dotClass: 'bg-[#8B5CF6]',
  },
  speaking: {
    label: 'Speaking',
    hint: 'UNHEARD AI is reading the reply aloud. Press Stop anytime to interrupt.',
    dotClass: 'bg-[#F044A7]',
  },
  paused: {
    label: 'Paused',
    hint: 'Conversation is paused. Click Resume or type below anytime.',
    dotClass: 'bg-[#FF795C]',
  },
  disconnected: {
    label: 'Error',
    hint: 'Voice input stopped. You can continue chatting by text below anytime.',
    dotClass: 'bg-[#FF5252]',
  },
  error: {
    label: 'Error',
    hint: 'Review the message below. Typed chat remains available anytime.',
    dotClass: 'bg-[#FF5252]',
  },
};

const SPEECH_RATES = [
  { value: 0.85, label: '0.85x · Calm' },
  { value: 1.0, label: '1.0x · Natural' },
  { value: 1.15, label: '1.15x · Brisk' },
  { value: 1.25, label: '1.25x · Fast' },
];

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function formatTurnTime(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, ' $1 ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitLongClauseForSpeech(segment: string, maxChunkLength: number): string[] {
  const trimmed = segment.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChunkLength) return [trimmed];

  const pieces: string[] = [];
  let remaining = trimmed;

  while (remaining.length > maxChunkLength) {
    const windowSlice = remaining.slice(0, maxChunkLength + 1);
    let splitIdx = -1;

    // Prefer splitting at a clause punctuation mark near the limit
    for (const sep of ['; ', ', ', ': ', ' — ', ' – ', ' - ']) {
      const idx = windowSlice.lastIndexOf(sep);
      if (idx > Math.floor(maxChunkLength * 0.45)) {
        splitIdx = idx + sep.length;
        break;
      }
    }

    // Fallback to nearest word boundary
    if (splitIdx === -1) {
      const spaceIdx = windowSlice.lastIndexOf(' ');
      if (spaceIdx > Math.floor(maxChunkLength * 0.35)) {
        splitIdx = spaceIdx + 1;
      } else {
        splitIdx = maxChunkLength;
      }
    }

    const head = remaining.slice(0, splitIdx).trim();
    if (head) pieces.push(head);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) {
    pieces.push(remaining);
  }
  return pieces;
}

function splitSpeechIntoChunks(text: string, maxChunkLength = 170): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  // Split at sentence endings while keeping punctuation attached to each sentence
  const rawSentences = clean
    .split(/(?<=[.!?…。।]["'”’)\]]?)\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);

  const normalizedUnits: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= maxChunkLength) {
      normalizedUnits.push(sentence);
    } else {
      normalizedUnits.push(...splitLongClauseForSpeech(sentence, maxChunkLength));
    }
  }

  const chunks: string[] = [];
  let current = '';

  for (const unit of normalizedUnits) {
    if (!current) {
      current = unit;
    } else if (current.length + 1 + unit.length <= maxChunkLength) {
      current = `${current} ${unit}`;
    } else {
      chunks.push(current);
      current = unit;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function AiVoiceCompanion({
  moodContext,
  onTalkToHuman,
  onCrisisResourcesClick,
}: AiVoiceCompanionProps) {
  const { settings } = useComfort();
  const osReducedMotion = useReducedMotion();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [healthCheckFailed, setHealthCheckFailed] = useState(false);
  const [speechRecSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [speechSynthSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );

  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [continuousMode, setContinuousMode] = useState<boolean>(false);
  const [speakReplies, setSpeakReplies] = useState<boolean>(true);

  const [voicePhase, setVoicePhase] = useState<VoiceSessionPhase>('idle');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecognitionRunning, setIsRecognitionRunning] = useState(false);

  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [textInput, setTextInput] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<CompanionErrorKind | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [hasMicStream, setHasMicStream] = useState(false);
  const [listeningMode, setListeningMode] = useState<ListeningMode>('just_listen');

  const orbControllerRef = useRef<CompanionOrbController | null>(null);
  const modeButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Per-tab isolated session ID (never stored across users or in shared globals)
  const sessionIdRef = useRef<string>(generateSessionId());

  // Microphone stream & audio analyser for 3D orb responsiveness
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  // Request & speech lifecycle guards
  const chatAbortRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const userEndedRef = useRef(false);
  const spokenTurnIdsRef = useRef<Set<string>>(new Set());
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechPlaybackIdRef = useRef(0);

  // Mutable state mirrors for asynchronous callbacks
  const turnsRef = useRef<TranscriptTurn[]>(turns);
  turnsRef.current = turns;
  const voicePhaseRef = useRef(voicePhase);
  voicePhaseRef.current = voicePhase;
  const micMutedRef = useRef(micMuted);
  micMutedRef.current = micMuted;
  const speakerMutedRef = useRef(speakerMuted);
  speakerMutedRef.current = speakerMuted;
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const isProcessingRef = useRef(isProcessing);
  isProcessingRef.current = isProcessing;
  const continuousModeRef = useRef(continuousMode);
  continuousModeRef.current = continuousMode;
  const speakRepliesRef = useRef(speakReplies);
  speakRepliesRef.current = speakReplies;
  const availableVoicesRef = useRef(availableVoices);
  availableVoicesRef.current = availableVoices;
  const selectedVoiceUriRef = useRef(selectedVoiceUri);
  selectedVoiceUriRef.current = selectedVoiceUri;
  const speechRateRef = useRef(speechRate);
  speechRateRef.current = speechRate;
  const moodContextRef = useRef(moodContext);
  moodContextRef.current = moodContext;
  const listeningModeRef = useRef<ListeningMode>(listeningMode);
  listeningModeRef.current = listeningMode;

  const orbStatus: CompanionOrbStatus = useMemo(() => {
    if (isSpeaking) return 'speaking';
    if (isProcessing) return 'processing';
    if (voicePhase === 'error') return 'error';
    if (voicePhase === 'requesting_mic') return 'requesting_mic';
    if (voicePhase === 'paused') return 'paused';
    if (voicePhase === 'active' && !micMuted && hasMicStream && isRecognitionRunning) {
      return 'listening';
    }
    if (voicePhase === 'active' && micMuted) return 'paused';
    return 'idle';
  }, [voicePhase, isSpeaking, isProcessing, micMuted, hasMicStream, isRecognitionRunning]);

  // Verify server health on mount
  useEffect(() => {
    const controller = new AbortController();
    fetchCompanionHealth(controller.signal)
      .then((data) => {
        setServerConfigured(data.configured);
        setHealthCheckFailed(false);
      })
      .catch((err) => {
        if ((err as Error)?.name === 'AbortError') return;
        setServerConfigured(null);
        setHealthCheckFailed(true);
      });
    return () => controller.abort();
  }, []);

  // Load real browser SpeechSynthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const loadVoices = () => {
      const raw = window.speechSynthesis.getVoices();
      if (!raw || raw.length === 0) return;
      const dedupedMap = new Map<string, SpeechSynthesisVoice>();
      for (const voice of raw) {
        const key = voice.voiceURI || `${voice.name}::${voice.lang}`;
        const existing = dedupedMap.get(key);
        if (!existing || (!existing.default && voice.default)) {
          dedupedMap.set(key, voice);
        }
      }
      const sorted = Array.from(dedupedMap.values()).sort((a, b) => {
        const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
        const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
        if (aEn !== bEn) return aEn - bEn;
        return a.name.localeCompare(b.name);
      });
      setAvailableVoices(sorted);

      const currentUri = selectedVoiceUriRef.current;
      const stillAvailable = Boolean(currentUri && sorted.some((v) => v.voiceURI === currentUri));
      if (!stillAvailable) {
        const preferred =
          sorted.find((v) => /natural|google|samantha|aria|jenny|zira/i.test(v.name)) ||
          sorted.find((v) => v.default) ||
          sorted[0];
        setSelectedVoiceUri(preferred ? preferred.voiceURI : '');
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({
      behavior: motionPaused ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [turns.length, liveUserDraft, isProcessing, motionPaused]);

  // 3D Cosmic Aurora Orb telemetry
  useEffect(() => {
    let rafId = 0;
    const freqData = new Uint8Array(64);

    const sampleAudio = () => {
      let level = 0;
      if (isSpeakingRef.current) {
        // Gentle rhythmic speaking envelope for browser SpeechSynthesis playback
        level = 0.42 + Math.abs(Math.sin(performance.now() * 0.009)) * 0.45;
      } else if (
        voicePhaseRef.current === 'active' &&
        !micMutedRef.current &&
        inputAnalyserRef.current
      ) {
        inputAnalyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        const bins = Math.min(28, freqData.length);
        for (let i = 0; i < bins; i++) {
          sum += freqData[i];
        }
        level = Math.min(1, sum / (bins * 110));
      } else if (isProcessingRef.current || voicePhaseRef.current === 'requesting_mic') {
        level = 0.28;
      }

      orbControllerRef.current?.setOrbTelemetry({
        status: orbStatus,
        level,
        showParticles: !settings.disableParticles && !settings.simplifiedMode,
      });

      rafId = window.requestAnimationFrame(sampleAudio);
    };

    rafId = window.requestAnimationFrame(sampleAudio);
    return () => window.cancelAnimationFrame(rafId);
  }, [orbStatus, settings.disableParticles, settings.simplifiedMode]);

  const clearScheduledRecognitionResume = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const stopSpeechRecognition = useCallback(() => {
    clearScheduledRecognitionResume();
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }
    setIsRecognitionRunning(false);
    setLiveUserDraft('');
  }, [clearScheduledRecognitionResume]);

  const stopSpeaking = useCallback((resumeListeningIfActive = false) => {
    speechPlaybackIdRef.current += 1;
    activeUtteranceRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    isSpeakingRef.current = false;

    if (
      resumeListeningIfActive &&
      !userEndedRef.current &&
      voicePhaseRef.current === 'active' &&
      continuousModeRef.current &&
      !micMutedRef.current &&
      !isProcessingRef.current
    ) {
      clearScheduledRecognitionResume();
      resumeTimerRef.current = window.setTimeout(() => {
        startRecognitionCycleRef.current?.();
      }, 280);
    }
  }, [clearScheduledRecognitionResume]);

  const releaseMicrophoneHardware = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
      inputAnalyserRef.current = null;
    }

    setHasMicStream(false);
  }, []);

  useEffect(() => {
    return () => {
      userEndedRef.current = true;
      chatAbortRef.current?.abort();
      stopSpeechRecognition();
      stopSpeaking(false);
      releaseMicrophoneHardware();
    };
  }, [releaseMicrophoneHardware, stopSpeaking, stopSpeechRecognition]);

  // Ref hook so callbacks can cleanly schedule recognition cycles without stale closures
  const startRecognitionCycleRef = useRef<(() => void) | null>(null);

  const speakAiReply = useCallback(
    (turnId: string, rawReply: string) => {
      if (spokenTurnIdsRef.current.has(turnId)) return;
      if (
        !speechSynthSupported ||
        speakerMutedRef.current ||
        !speakRepliesRef.current ||
        voicePhaseRef.current === 'paused'
      ) {
        return;
      }

      const cleanReply = stripMarkdownForSpeech(rawReply);
      const chunks = splitSpeechIntoChunks(cleanReply);
      if (chunks.length === 0) return;

      // Prevent feedback loop: stop speech recognition BEFORE speaking aloud
      stopSpeechRecognition();
      const playbackId = ++speechPlaybackIdRef.current;
      activeUtteranceRef.current = null;
      window.speechSynthesis.cancel();
      spokenTurnIdsRef.current.add(turnId);

      const voicePool =
        availableVoicesRef.current.length > 0
          ? availableVoicesRef.current
          : window.speechSynthesis.getVoices();
      const chosenVoice =
        voicePool.find((v) => v.voiceURI === selectedVoiceUriRef.current) ||
        voicePool.find((v) => v.default) ||
        voicePool[0];
      const targetRate = Math.min(2, Math.max(0.5, Number(speechRateRef.current) || 1.0));

      const finishPlayback = () => {
        if (playbackId !== speechPlaybackIdRef.current) return;
        activeUtteranceRef.current = null;
        setIsSpeaking(false);
        isSpeakingRef.current = false;

        // Echo decay guard: wait 350ms after playback finishes before resuming mic recognition
        if (
          !userEndedRef.current &&
          voicePhaseRef.current === 'active' &&
          continuousModeRef.current &&
          !micMutedRef.current &&
          !isProcessingRef.current
        ) {
          clearScheduledRecognitionResume();
          resumeTimerRef.current = window.setTimeout(() => {
            startRecognitionCycleRef.current?.();
          }, 350);
        }
      };

      setIsSpeaking(true);
      isSpeakingRef.current = true;

      const speakChunkAt = (index: number) => {
        if (playbackId !== speechPlaybackIdRef.current) return;
        if (
          !speechSynthSupported ||
          speakerMutedRef.current ||
          !speakRepliesRef.current ||
          userEndedRef.current
        ) {
          finishPlayback();
          return;
        }
        if (index >= chunks.length) {
          finishPlayback();
          return;
        }

        let utterance: SpeechSynthesisUtterance;
        try {
          utterance = new SpeechSynthesisUtterance(chunks[index]);
          if (chosenVoice) {
            try {
              utterance.voice = chosenVoice;
            } catch {
              // Fallback gracefully to utterance.lang / default browser voice
            }
            if (chosenVoice.lang) {
              utterance.lang = chosenVoice.lang;
            }
          }
          utterance.rate = targetRate;
          utterance.pitch = 1.0;
        } catch {
          finishPlayback();
          return;
        }

        activeUtteranceRef.current = utterance;

        utterance.onend = () => {
          if (
            playbackId !== speechPlaybackIdRef.current ||
            activeUtteranceRef.current !== utterance
          ) {
            return;
          }
          speakChunkAt(index + 1);
        };

        utterance.onerror = () => {
          if (
            playbackId !== speechPlaybackIdRef.current ||
            activeUtteranceRef.current !== utterance
          ) {
            return;
          }
          finishPlayback();
        };

        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          finishPlayback();
        }
      };

      speakChunkAt(0);
    },
    [clearScheduledRecognitionResume, speechSynthSupported, stopSpeechRecognition]
  );

  // Keep speaker mute synced immediately
  useEffect(() => {
    if (speakerMuted) {
      stopSpeaking(false);
    }
  }, [speakerMuted, stopSpeaking]);

  const sendMessageToAi = useCallback(
    async (rawText: string, via: 'voice' | 'text') => {
      const cleanMessage = rawText.trim();
      if (!cleanMessage) return;
      if (isProcessingRef.current) return;

      // Stop recognition while processing & speaking so no feedback or overlapping turns occur
      if (via === 'voice') {
        stopSpeechRecognition();
      }
      stopSpeaking(false);
      setErrorBanner(null);
      setErrorKind(null);
      setInfoNote(null);

      if (chatAbortRef.current) {
        chatAbortRef.current.abort();
      }
      const chatController = new AbortController();
      chatAbortRef.current = chatController;
      const requestId = ++activeRequestIdRef.current;

      const userTurnId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const userTurn: TranscriptTurn = {
        id: userTurnId,
        role: 'user',
        text: cleanMessage,
        via,
        timestamp: formatTurnTime(),
      };

      const priorHistory: CompanionTurnPayload[] = turnsRef.current
        .filter((t) => !t.failed)
        .slice(-10)
        .map((t) => ({
          role: t.role,
          text: t.text,
        }));

      setTurns((prev) => [...prev, userTurn]);
      setIsProcessing(true);
      isProcessingRef.current = true;
      orbControllerRef.current?.triggerPulse();

      try {
        const result = await sendCompanionChat({
          message: cleanMessage,
          history: priorHistory,
          sessionId: sessionIdRef.current,
          moodContext: moodContextRef.current,
          listeningMode: listeningModeRef.current,
          signal: chatController.signal,
        });

        // Ignore late response if Stop / End & Clear or a newer request superseded this one
        if (requestId !== activeRequestIdRef.current) return;

        const aiTurnId = `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const aiTurn: TranscriptTurn = {
          id: aiTurnId,
          role: 'model',
          text: result.reply,
          via: via === 'voice' || (speakRepliesRef.current && !speakerMutedRef.current) ? 'voice' : 'text',
          timestamp: formatTurnTime(),
        };

        setIsProcessing(false);
        isProcessingRef.current = false;
        setTurns((prev) => [...prev, aiTurn]);
        orbControllerRef.current?.triggerPulse();

        // Only speak after receiving a genuine, valid AI reply
        speakAiReply(aiTurnId, result.reply);

        // If speech output is muted/disabled and user explicitly enabled continuous turn-taking
        if (
          via === 'voice' &&
          (speakerMutedRef.current || !speakRepliesRef.current || !speechSynthSupported) &&
          voicePhaseRef.current === 'active' &&
          continuousModeRef.current &&
          !micMutedRef.current
        ) {
          clearScheduledRecognitionResume();
          resumeTimerRef.current = window.setTimeout(() => {
            startRecognitionCycleRef.current?.();
          }, 250);
        }
      } catch (err) {
        if (requestId !== activeRequestIdRef.current) return;

        setIsProcessing(false);
        isProcessingRef.current = false;
        if ((err as Error)?.name === 'AbortError') return;

        // Never remain stuck in listening or auto-restart over a backend error
        stopSpeechRecognition();
        setVoicePhase('error');

        // Mark failed user turn and preserve message in text box so nothing is lost
        setTurns((prev) =>
          prev.map((t) => (t.id === userTurnId ? { ...t, failed: true } : t))
        );
        setTextInput((prev) => (prev.trim() ? prev : cleanMessage));

        const isPermissionOrAuthError =
          err instanceof CompanionApiError &&
          (err.code === 'PERMISSION_DENIED' ||
            err.code === 'MISSING_API_KEY' ||
            err.code === 'API_KEY_INVALID' ||
            err.details?.upstreamStatus === 403);

        const isQuotaError =
          err instanceof CompanionApiError &&
          (err.code === 'RESOURCE_EXHAUSTED' ||
            err.code === 'SESSION_RATE_LIMITED' ||
            err.code === 'RATE_LIMITED' ||
            err.status === 429);

        const isBusyOrTimeout =
          err instanceof CompanionApiError &&
          (err.code === 'SERVER_BUSY' ||
            err.code === 'AI_TIMEOUT' ||
            err.status === 503 ||
            err.status === 504);

        const errMessage =
          err instanceof Error
            ? err.message
            : 'Unable to reach conversational AI right now.';

        if (isQuotaError) {
          setErrorKind('gemini_quota');
          setErrorBanner(
            `${errMessage} Your message is preserved in the input box below—please wait a few seconds before sending again.`
          );
        } else if (isBusyOrTimeout) {
          setErrorKind('gemini_busy');
          setErrorBanner(
            `${errMessage} Your message is preserved in the input box below so you can resend anytime.`
          );
        } else if (isPermissionOrAuthError) {
          setErrorKind('gemini_error');
          setErrorBanner(
            `${errMessage} (Configure a permitted server GEMINI_API_KEY in Settings > Secrets. Your message is preserved below.)`
          );
        } else {
          setErrorKind('gemini_error');
          setErrorBanner(
            `${errMessage} (Your message is preserved in the input box below.)`
          );
        }
      }
    },
    [
      clearScheduledRecognitionResume,
      speakAiReply,
      speechSynthSupported,
      stopSpeaking,
      stopSpeechRecognition,
    ]
  );

  const startRecognitionCycle = useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionCtor();
    if (
      !RecognitionCtor ||
      userEndedRef.current ||
      voicePhaseRef.current !== 'active' ||
      micMutedRef.current ||
      isSpeakingRef.current ||
      isProcessingRef.current
    ) {
      return;
    }

    stopSpeechRecognition();

    const recognition = new RecognitionCtor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';

    let finalTranscript = '';
    let utteranceDispatched = false;
    let terminalError = false;

    recognition.onstart = () => {
      if (recognitionRef.current !== recognition) return;
      setIsRecognitionRunning(true);
      setErrorBanner(null);
      setErrorKind(null);
    };

    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      // Feedback-loop & duplicate-send guard: accept only one final utterance per recognition turn
      if (utteranceDispatched || isSpeakingRef.current || isProcessingRef.current) return;

      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          finalTranscript += `${text} `;
        } else {
          interim += text;
        }
      }

      const preview = `${finalTranscript}${interim}`.trim();
      setLiveUserDraft(preview);

      if (finalTranscript.trim()) {
        utteranceDispatched = true;
        const spokenText = finalTranscript.trim();
        finalTranscript = '';
        stopSpeechRecognition();
        void sendMessageToAi(spokenText, 'voice');
      }
    };

    recognition.onerror = (ev) => {
      if (recognitionRef.current !== recognition) return;
      const errCode = ev.error;

      if (errCode === 'aborted') {
        return;
      }

      if (errCode === 'no-speech') {
        // Stop cleanly without repeatedly auto-restarting the microphone
        terminalError = true;
        setIsRecognitionRunning(false);
        releaseMicrophoneHardware();
        setVoicePhase('idle');
        setInfoNote('No speech detected—microphone stopped. Click Start Conversation to speak again or type below.');
        return;
      }

      terminalError = true;
      setIsRecognitionRunning(false);
      releaseMicrophoneHardware();
      setVoicePhase('error');

      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        setErrorKind('mic_denied');
        setErrorBanner(
          'Microphone or browser speech recognition permission was denied or blocked (embedded previews often block microphone access). Allow access in browser site settings, or continue with typed chat below.'
        );
        return;
      }

      if (errCode === 'audio-capture') {
        setErrorKind('audio_capture');
        setErrorBanner(
          'No active microphone audio was detected. Check your microphone input device and try again, or type below.'
        );
        return;
      }

      if (errCode === 'network') {
        setErrorKind('speech_network');
        setErrorBanner(
          'Browser speech recognition could not connect to its speech service (network error). Test voice on the published HTTPS site, or use typed chat below.'
        );
        return;
      }

      setErrorKind('speech_network');
      setErrorBanner(
        `Speech recognition failed (${errCode}). You can still use typed chat below.`
      );
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      setIsRecognitionRunning(false);
      setLiveUserDraft('');

      if (
        terminalError ||
        utteranceDispatched ||
        userEndedRef.current ||
        voicePhaseRef.current !== 'active' ||
        micMutedRef.current ||
        isSpeakingRef.current ||
        isProcessingRef.current
      ) {
        return;
      }

      // Do not repeatedly auto-restart the microphone when a capture cycle ends without speech
      releaseMicrophoneHardware();
      setVoicePhase('idle');
      setInfoNote('Listening finished. Click Start Conversation whenever you want to speak again, or type below.');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      setIsRecognitionRunning(false);
      releaseMicrophoneHardware();
      setVoicePhase('error');
      setErrorKind('speech_network');
      setErrorBanner(
        err instanceof Error
          ? `Could not start browser speech recognition: ${err.message} Typed chat below still works.`
          : 'Could not start browser speech recognition. Typed chat below still works.'
      );
    }
  }, [
    releaseMicrophoneHardware,
    sendMessageToAi,
    stopSpeechRecognition,
  ]);

  startRecognitionCycleRef.current = startRecognitionCycle;

  const handleStartConversation = async () => {
    userEndedRef.current = false;
    setErrorBanner(null);
    setErrorKind(null);
    setInfoNote(null);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setVoicePhase('error');
      setErrorKind('speech_network');
      setErrorBanner('You appear to be offline. Reconnect to the internet and try again.');
      return;
    }

    if (!speechRecSupported) {
      setVoicePhase('error');
      setErrorKind('unsupported_recognition');
      setErrorBanner(
        'Browser speech recognition (SpeechRecognition / webkitSpeechRecognition) is not supported in this browser. Use Chrome, Edge, or Safari over HTTPS for voice input, or use typed chat below.'
      );
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoicePhase('error');
      setErrorKind('unsupported_recognition');
      setErrorBanner(
        'Microphone capture is not supported in this browser. You can talk with UNHEARD AI via typed chat below.'
      );
      return;
    }

    setVoicePhase('requesting_mic');

    try {
      // Unlock speechSynthesis in the user's direct click gesture for Safari/iOS/Chrome
      if (speechSynthSupported) {
        window.speechSynthesis.cancel();
      }

      if (!micStreamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStreamRef.current = stream;
        setHasMicStream(true);

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          try {
            const inputCtx = new AudioCtx();
            if (inputCtx.state === 'suspended') {
              void inputCtx.resume().catch(() => {});
            }
            inputCtxRef.current = inputCtx;
            const source = inputCtx.createMediaStreamSource(stream);
            const analyser = inputCtx.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.8;
            source.connect(analyser);
            inputAnalyserRef.current = analyser;
          } catch {
            // Optional 3D orb audio analyser failed; proceed cleanly with speech recognition
          }
        }
      }

      setMicMuted(false);
      setVoicePhase('active');
      voicePhaseRef.current = 'active';
      orbControllerRef.current?.triggerPulse();
      startRecognitionCycle();
    } catch (err) {
      releaseMicrophoneHardware();
      setVoicePhase('error');
      const errName = (err as { name?: string })?.name;
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorKind('mic_denied');
      } else if (errName === 'NotFoundError' || errName === 'NotReadableError') {
        setErrorKind('audio_capture');
      } else {
        setErrorKind('mic_denied');
      }
      setErrorBanner(`${describeMicrophoneError(err)} Typed chat below remains usable.`);
    }
  };

  const handleTogglePause = () => {
    if (voicePhase === 'active') {
      setVoicePhase('paused');
      voicePhaseRef.current = 'paused';
      stopSpeechRecognition();
      if (speechSynthSupported && window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
      }
      if (micStreamRef.current) {
        micStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
    } else if (voicePhase === 'paused') {
      setVoicePhase('active');
      voicePhaseRef.current = 'active';
      if (micStreamRef.current && !micMuted) {
        micStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
      }
      if (speechSynthSupported && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      } else if (!micMuted && !isSpeakingRef.current && !isProcessingRef.current) {
        startRecognitionCycle();
      }
    }
  };

  const handleToggleMicMute = () => {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    micMutedRef.current = nextMuted;

    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted && voicePhaseRef.current === 'active';
      });
    }

    if (nextMuted) {
      stopSpeechRecognition();
    } else if (
      voicePhaseRef.current === 'active' &&
      !isSpeakingRef.current &&
      !isProcessingRef.current
    ) {
      startRecognitionCycle();
    }
  };

  const handleToggleSpeakerMute = () => {
    const nextMuted = !speakerMuted;
    setSpeakerMuted(nextMuted);
    speakerMutedRef.current = nextMuted;
    if (nextMuted) {
      stopSpeaking(false);
    }
  };

  const handleStopConversation = () => {
    userEndedRef.current = true;
    activeRequestIdRef.current += 1;
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    stopSpeechRecognition();
    stopSpeaking(false);
    releaseMicrophoneHardware();
    setLiveUserDraft('');
    setVoicePhase('idle');
    setMicMuted(false);
    setIsProcessing(false);
    isProcessingRef.current = false;
    setErrorBanner(null);
    setErrorKind(null);
    setInfoNote('Stopped listening, speech output, and active request. Press Start Conversation anytime or keep typing below.');
  };

  const handleEndConversation = () => {
    userEndedRef.current = true;
    activeRequestIdRef.current += 1;
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    stopSpeechRecognition();
    stopSpeaking(false);
    releaseMicrophoneHardware();
    spokenTurnIdsRef.current.clear();
    sessionIdRef.current = generateSessionId();
    setLiveUserDraft('');
    setVoicePhase('idle');
    setMicMuted(false);
    setIsProcessing(false);
    isProcessingRef.current = false;
    setTurns([]);
    setErrorBanner(null);
    setErrorKind(null);
    setInfoNote('Conversation stopped, microphone released, and temporary session data cleared.');
  };

  const handleClearChat = useCallback(() => {
    activeRequestIdRef.current += 1;
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    stopSpeaking(false);
    spokenTurnIdsRef.current.clear();
    sessionIdRef.current = generateSessionId();
    setLiveUserDraft('');
    setIsProcessing(false);
    isProcessingRef.current = false;
    setTurns([]);
    setErrorBanner(null);
    setErrorKind(null);
    setCopiedSummary(false);
    setInfoNote(
      'Chat cleared from this browser tab. Anything already sent cannot be unsent, and a fresh session has started.'
    );
  }, [stopSpeaking]);

  const handleSelectStarterPrompt = useCallback((prompt: string) => {
    setTextInput(prompt);
    setErrorBanner(null);
    setErrorKind(null);
    window.requestAnimationFrame(() => {
      textInputRef.current?.focus();
    });
  }, []);

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isProcessingRef.current) return;
    const clean = textInput.trim();
    if (!clean) return;
    setTextInput('');
    void sendMessageToAi(clean, 'text');
  };

  const handleCopySessionNotes = async () => {
    if (turns.length === 0) return;
    const summaryText = turns
      .map((t) => `${t.role === 'user' ? 'Me' : 'UNHEARD AI'}: ${t.text}`)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2400);
    } catch {
      setErrorBanner('Clipboard permission blocked. You can highlight and copy lines manually.');
    }
  };

  const statusInfo = STATUS_META[orbStatus];
  const createOrbScene = useCallback(
    ({ isSoftwareGl, isMobile }: { isSoftwareGl: boolean; isMobile: boolean }) =>
      createVoiceCompanionOrbScene({ isSoftwareGl, isMobile }),
    []
  );

  const handleListeningModeKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (index + 1) % LISTENING_MODE_OPTIONS.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex =
        (index - 1 + LISTENING_MODE_OPTIONS.length) % LISTENING_MODE_OPTIONS.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = LISTENING_MODE_OPTIONS.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const target = LISTENING_MODE_OPTIONS[nextIndex];
      setListeningMode(target.id);
      modeButtonRefs.current[nextIndex]?.focus();
    }
  };

  const isSessionActive =
    voicePhase === 'requesting_mic' ||
    voicePhase === 'active' ||
    voicePhase === 'paused';

  return (
    <section
      id="ai-companion"
      aria-labelledby="ai-companion-heading"
      className="relative border-b border-[#E9D5FF]/12 bg-[#130B26]/86 py-12 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#F044A7]/35 bg-[#241044]/90 px-3 py-1 text-xs font-medium text-[#FFC66D]">
              <Bot className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
              <span>AI Voice Companion · Open-Ended Conversation</span>
            </div>
            <h2
              id="ai-companion-heading"
              className="mt-3 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-4xl"
            >
              Talk about anything on your mind—by voice or text.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              Natural AI conversation powered by Gemini on a secure backend with browser speech
              recognition and voice synthesis. Talk about your day, college, work, hobbies, jokes,
              movies, coding, or heavy moments—clearly AI, never pretending to be human.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowPrivacyInfo((v) => !v)}
            aria-expanded={showPrivacyInfo}
            aria-controls="ai-companion-privacy-panel"
            className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl border border-[#E9D5FF]/25 bg-[#241044]/90 px-3.5 py-2 text-xs font-medium text-[#E9D5FF] transition-colors hover:border-[#FFC66D]/55 hover:text-[#FFF8FC] sm:self-auto"
          >
            <Info className="h-4 w-4 text-[#FFC66D]" aria-hidden="true" />
            <span>{showPrivacyInfo ? 'Hide AI Privacy Note' : 'AI & Privacy Notice'}</span>
          </button>
        </div>

        {/* Always-visible AI Support Tool & Safety Boundary Card */}
        <div
          role="note"
          aria-label="AI support tool boundary and crisis guidance"
          className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-[#FF795C]/35 bg-[#241044]/92 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF795C]" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
              <strong className="font-semibold text-[#FFF8FC]">
                AI support tool, not a therapist or emergency service:
              </strong>{' '}
              UNHEARD AI is an automated companion for reflection and everyday conversation. It
              cannot diagnose, provide clinical therapy, or respond in a crisis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onCrisisResourcesClick) {
                onCrisisResourcesClick();
              } else {
                document
                  .getElementById('emergency-guidance')
                  ?.scrollIntoView({ behavior: motionPaused ? 'auto' : 'smooth' });
              }
            }}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#FF795C]/50 bg-[#130B26]/90 px-3.5 py-2 text-xs font-semibold text-[#FFC66D] transition-colors hover:border-[#FFC66D] hover:text-[#FFF8FC] sm:whitespace-nowrap"
          >
            View crisis helplines &amp; emergency numbers
          </button>
        </div>

        {showPrivacyInfo && (
          <div
            id="ai-companion-privacy-panel"
            className="mt-4 rounded-2xl border border-[#FFC66D]/30 bg-[#241044]/95 p-4 text-xs leading-relaxed text-[#E9D5FF] sm:p-5 sm:text-sm"
          >
            <p className="font-semibold text-[#FFF8FC]">
              How this AI Voice Companion actually handles speech, messages &amp; credentials:
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-[#FFF8FC]">Transparent AI identity:</strong> You are talking
                with an AI companion powered by Google Gemini—not a human listener, therapist, or
                emergency service.
              </li>
              <li>
                <strong className="text-[#FFF8FC]">Browser speech recognition:</strong> Microphone
                permission is requested only when you click <em>Start Conversation</em> and released
                when you click <em>Stop Conversation</em>. Your browser or OS speech vendor (such as
                Google, Apple, or Microsoft) processes microphone audio to transcribe speech into
                text; UNHEARD&apos;s server does not save audio clips in this mode.
              </li>
              <li>
                <strong className="text-[#FFF8FC]">What is sent for AI replies:</strong> When you
                send a message, your message, up to 10 recent turns from this open tab, your
                selected listening preference, and an optional mood label are sent via UNHEARD&apos;s
                backend (<code className="text-[#FFC66D]">/api/companion/chat</code>) to Google&apos;s
                Gemini API under Google&apos;s API terms. Avoid sharing passwords, government IDs,
                or financial details.
              </li>
              <li>
                <strong className="text-[#FFF8FC]">Session memory &amp; server reality:</strong>{' '}
                UNHEARD does not run user accounts or a transcript database, and avoids logging chat
                text or <code className="text-[#FFC66D]">GEMINI_API_KEY</code>. The server keeps
                temporary in-memory rate-limit timestamps for up to 60 seconds, and hosting or proxy
                networks may log standard HTTP metadata (such as IP address, URL, and timestamp).
                Use <em>Clear Chat</em> or refresh to clear the transcript in this tab.
              </li>
            </ul>
          </div>
        )}

        {healthCheckFailed && serverConfigured === null && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-[#FFC66D]/45 bg-[#241044] p-4 text-xs leading-relaxed text-[#FFF8FC] sm:text-sm"
          >
            <p className="font-semibold text-[#FFC66D]">Could not verify AI backend status</p>
            <p className="mt-1 text-[#E9D5FF]">
              The companion server health check did not respond. You can still type a message below
              to test connection, or check your network and refresh this page.
            </p>
          </div>
        )}

        {serverConfigured === false && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-[#FF795C]/45 bg-[#241044] p-4 text-xs leading-relaxed text-[#FFF8FC] sm:text-sm"
          >
            <p className="font-semibold text-[#FFC66D]">Server Gemini API key not detected</p>
            <p className="mt-1 text-[#E9D5FF]">
              Configure a permitted <code className="text-[#FFC66D]">GEMINI_API_KEY</code> in{' '}
              <strong>Settings &gt; Secrets</strong> so AI replies can connect.
            </p>
          </div>
        )}

        {/* Listening Style Selector (temporary session memory only) */}
        <div className="mt-5 rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/78 px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3
              id="listening-mode-heading"
              className="text-xs font-semibold tracking-wide text-[#FFF8FC] uppercase"
            >
              Choose how you want to be heard
            </h3>
            <span className="text-[11px] text-[#E9D5FF]/85">
              Applies to voice &amp; typed chat · Session only
            </span>
          </div>

          <div
            role="radiogroup"
            aria-labelledby="listening-mode-heading"
            className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          >
            {LISTENING_MODE_OPTIONS.map((option, idx) => {
              const selected = listeningMode === option.id;
              return (
                <button
                  key={option.id}
                  ref={(el) => {
                    modeButtonRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setListeningMode(option.id)}
                  onKeyDown={(e) => handleListeningModeKeyDown(e, idx)}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC66D] ${
                    selected
                      ? 'border-[#FFC66D]/80 bg-[#130B26]/95 shadow-[0_0_20px_rgba(240,68,167,0.16)]'
                      : 'border-[#E9D5FF]/16 bg-[#130B26]/65 hover:border-[#F044A7]/50 hover:bg-[#130B26]/85'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold sm:text-sm ${
                        selected ? 'text-[#FFC66D]' : 'text-[#FFF8FC]'
                      }`}
                    >
                      {option.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-[#FFC66D] bg-[#F044A7]/25 text-[#FFC66D]'
                          : 'border-[#E9D5FF]/35 bg-transparent'
                      }`}
                    >
                      {selected && <Check className="h-2.5 w-2.5" />}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#E9D5FF]/85">
                    {option.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: 3D Orb & Voice Controls */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/85 p-4 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-6 lg:col-span-5">
            <div>
              {/* Status Indicator & Voice Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/85 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5" role="status" aria-live="polite">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusInfo.dotClass} ${
                      orbStatus !== 'idle' &&
                      orbStatus !== 'paused' &&
                      orbStatus !== 'error' &&
                      !motionPaused
                        ? 'animate-pulse'
                        : ''
                    }`}
                  />
                  <span className="text-xs font-semibold tracking-wide text-[#FFF8FC] uppercase">
                    {statusInfo.label}
                  </span>
                </div>

                {hasMicStream && !micMuted && isRecognitionRunning && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#FFC66D]/45 bg-[#FFC66D]/12 px-2 py-0.5 text-[10px] font-semibold text-[#FFC66D]">
                    <Mic className="h-3 w-3" aria-hidden="true" />
                    Mic Active
                  </span>
                )}
              </div>

              {/* Voice & Speed Controls */}
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/80 px-3 py-2 text-[11px] text-[#E9D5FF]">
                  <span className="shrink-0">Voice:</span>
                  <select
                    aria-label="Choose browser speech voice"
                    value={selectedVoiceUri}
                    onChange={(e) => setSelectedVoiceUri(e.target.value)}
                    disabled={!speechSynthSupported || availableVoices.length === 0}
                    className="min-h-[32px] min-w-0 flex-1 truncate rounded-lg border border-[#E9D5FF]/20 bg-[#241044] px-2 py-1 text-[11px] font-medium text-[#FFF8FC] focus:border-[#F044A7] disabled:opacity-60"
                  >
                    {availableVoices.length === 0 ? (
                      <option value="">Browser Default Voice</option>
                    ) : (
                      availableVoices.map((v, idx) => (
                        <option key={`${v.voiceURI || v.name}-${v.lang}-${idx}`} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/80 px-3 py-2 text-[11px] text-[#E9D5FF]">
                  <span className="shrink-0">Rate:</span>
                  <select
                    aria-label="Choose AI speech rate"
                    value={speechRate}
                    onChange={(e) => setSpeechRate(Number(e.target.value))}
                    disabled={!speechSynthSupported}
                    className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-[#E9D5FF]/20 bg-[#241044] px-2 py-1 text-[11px] font-medium text-[#FFF8FC] focus:border-[#F044A7] disabled:opacity-60"
                  >
                    {SPEECH_RATES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* 3D Interactive Companion Orb */}
              <div className="relative mt-4 aspect-square max-h-[290px] w-full overflow-hidden rounded-2xl border border-[#E9D5FF]/14 bg-[#130B26]/75">
                {settings.disable3DBackgrounds ? (
                  <div className="bg-universe-fallback flex h-full w-full flex-col items-center justify-center p-6 text-center">
                    <div
                      className={`h-24 w-24 rounded-full border border-[#FFC66D]/50 bg-gradient-to-br from-[#8B5CF6]/70 via-[#F044A7]/60 to-[#FF795C]/50 shadow-[0_0_40px_rgba(240,68,167,0.45)] transition-transform ${
                        orbStatus === 'speaking' || orbStatus === 'listening'
                          ? 'scale-110'
                          : 'scale-100'
                      }`}
                    />
                    <p className="mt-4 text-xs text-[#E9D5FF]">3D backgrounds disabled in Comfort</p>
                  </div>
                ) : (
                  <ViewportThreeCanvas<CompanionOrbController>
                    createScene={createOrbScene}
                    interactive
                    onControllerReady={(ctrl) => {
                      orbControllerRef.current = ctrl;
                    }}
                    onClickCanvas={(_x, _y, ctrl) => ctrl.triggerPulse()}
                    ariaLabel="Interactive 3D Cosmic Aurora Companion Orb reacting to microphone listening, AI processing, AI speech output, paused, disconnected, and error states."
                    className="h-full w-full"
                  />
                )}

                <div className="pointer-events-none absolute right-3 bottom-3 left-3 rounded-xl border border-[#E9D5FF]/14 bg-[#130B26]/82 px-3 py-2 text-center backdrop-blur-sm">
                  <p className="text-[11px] leading-snug text-[#E9D5FF]">{statusInfo.hint}</p>
                </div>
              </div>
            </div>

            {/* Voice Session Controls */}
            <div className="mt-4 space-y-2.5">
              {!isSessionActive ? (
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleStartConversation()}
                      className="bg-aurora-cta flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-[#130B26] shadow-[0_0_28px_rgba(240,68,167,0.42)] transition-all hover:shadow-[0_0_36px_rgba(255,121,92,0.58)] active:scale-[0.985]"
                    >
                      {voicePhase === 'error' ? (
                        <>
                          <RefreshCw className="h-4 w-4" aria-hidden="true" />
                          Retry Voice Conversation
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" aria-hidden="true" />
                          Start Conversation
                        </>
                      )}
                    </button>

                    {(isProcessing || isSpeaking) && (
                      <button
                        type="button"
                        onClick={handleStopConversation}
                        className="flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FF795C]/55 bg-[#130B26] px-4 py-3 text-xs font-semibold text-[#FF795C] transition-colors hover:bg-[#FF795C]/15"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop
                      </button>
                    )}
                  </div>

                  {!speechRecSupported && (
                    <p className="px-1 text-center text-[11px] leading-snug text-[#FFC66D]/90">
                      Browser speech recognition is unavailable here—typed chat below works anytime.
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={voicePhase === 'requesting_mic'}
                    onClick={handleTogglePause}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FFC66D]/45 bg-[#130B26] px-3 py-2 text-xs font-semibold text-[#FFC66D] transition-colors hover:bg-[#FFC66D]/12 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {voicePhase === 'paused' ? (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleStopConversation}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FF795C]/45 bg-[#130B26] px-3 py-2 text-xs font-semibold text-[#FF795C] transition-colors hover:bg-[#FF795C]/12"
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    Stop Conversation
                  </button>
                </div>
              )}

              {/* Mute/Unmute, Stop Speaking & Continuous Mode */}
              <div className="flex flex-wrap items-center gap-2">
                {hasMicStream && (
                  <button
                    type="button"
                    onClick={handleToggleMicMute}
                    aria-pressed={micMuted}
                    className={`flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      micMuted
                        ? 'border-[#FF795C]/60 bg-[#FF795C]/15 text-[#FFF8FC]'
                        : 'border-[#E9D5FF]/18 bg-[#130B26]/80 text-[#E9D5FF] hover:border-[#F044A7]/50'
                    }`}
                  >
                    {micMuted ? (
                      <>
                        <MicOff className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                        Unmute Mic
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                        Mute Mic
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleSpeakerMute}
                  aria-pressed={speakerMuted}
                  className={`flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    speakerMuted
                      ? 'border-[#FF795C]/60 bg-[#FF795C]/15 text-[#FFF8FC]'
                      : 'border-[#E9D5FF]/18 bg-[#130B26]/80 text-[#E9D5FF] hover:border-[#F044A7]/50'
                  }`}
                >
                  {speakerMuted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-[#FF795C]" aria-hidden="true" />
                      Unmute Voice
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                      Mute Voice
                    </>
                  )}
                </button>

                {isSpeaking && (
                  <button
                    type="button"
                    onClick={() => stopSpeaking(true)}
                    className="flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FFC66D]/60 bg-[#130B26] px-3 py-1.5 text-xs font-semibold text-[#FFC66D] hover:bg-[#FFC66D]/15"
                  >
                    <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                    Stop Speaking
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-0.5 text-[11px] text-[#E9D5FF]/85">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={continuousMode}
                    onChange={(e) => setContinuousMode(e.target.checked)}
                    className="accent-[#F044A7]"
                  />
                  <span>Auto-listen after AI speaks</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={speakReplies && !speakerMuted}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSpeakReplies(checked);
                      if (checked && speakerMuted) setSpeakerMuted(false);
                      if (!checked) stopSpeaking(false);
                    }}
                    className="accent-[#F044A7]"
                  />
                  <span>Speak AI replies aloud</span>
                </label>
              </div>
            </div>
          </div>

          {/* Right Column: Conversation Transcript, Text Fallback & Human Bridge */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/85 p-4 shadow-[0_24px_64px_rgba(19,11,38,0.68)] sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9D5FF]/12 pb-3">
              <div>
                <h3 className="font-display text-base font-medium text-[#FFF8FC] sm:text-lg">
                  Conversation Transcript
                </h3>
                <p className="text-[11px] text-[#E9D5FF]/85">
                  {voicePhase === 'active'
                    ? 'Voice mode active · Tab memory only (sent to Google Gemini when you speak)'
                    : 'Text works anytime · Tab memory only (sent to Google Gemini when you send)'}
                </p>
              </div>

              {(turns.length > 0 || Boolean(liveUserDraft) || isSessionActive) && (
                <div className="flex flex-wrap items-center gap-2">
                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleCopySessionNotes()}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/22 bg-[#130B26]/85 px-2.5 py-1 text-[11px] font-medium text-[#E9D5FF] hover:border-[#FFC66D]/55 hover:text-[#FFF8FC]"
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="h-3 w-3 text-[#FFC66D]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-[#F044A7]" aria-hidden="true" />
                          Copy Chat
                        </>
                      )}
                    </button>
                  )}
                  {(turns.length > 0 || Boolean(liveUserDraft)) && (
                    <button
                      type="button"
                      onClick={handleClearChat}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E9D5FF]/22 bg-[#130B26]/85 px-2.5 py-1 text-[11px] font-medium text-[#E9D5FF] hover:border-[#FF795C]/55 hover:text-[#FFF8FC]"
                    >
                      <Trash2 className="h-3 w-3 text-[#FF795C]" aria-hidden="true" />
                      Clear Chat
                    </button>
                  )}
                  {isSessionActive && (
                    <button
                      type="button"
                      onClick={handleEndConversation}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#FF795C]/40 bg-[#130B26]/85 px-2.5 py-1 text-[11px] font-medium text-[#FF795C] hover:border-[#FF795C] hover:text-[#FFF8FC]"
                    >
                      <Square className="h-3 w-3" aria-hidden="true" />
                      End Voice
                    </button>
                  )}
                </div>
              )}
            </div>

            <div
              aria-label="Conversation transcript"
              aria-live="polite"
              className="my-4 min-h-[300px] max-h-[420px] space-y-3 overflow-y-auto rounded-xl border border-[#E9D5FF]/12 bg-[#130B26]/75 p-3.5 sm:h-[360px] sm:max-h-none sm:p-4"
            >
              {turns.length === 0 && !liveUserDraft && !isProcessing ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center px-2 py-3 text-center sm:px-4">
                  <ShieldCheck className="h-8 w-8 text-[#8B5CF6]" aria-hidden="true" />
                  <p className="mt-3 font-display text-base font-medium text-[#FFF8FC]">
                    Press Start Conversation to speak, or type anything below.
                  </p>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#E9D5FF]/85 sm:text-sm">
                    College, coding, movies, food, stress, hobbies, jokes, or random late-night
                    thoughts—there is no script and no fixed topic list.
                  </p>

                  <div className="mt-4 w-full max-w-lg">
                    <p className="text-[11px] font-medium text-[#FFC66D]">
                      Optional starter prompts (fills the box below without sending):
                    </p>
                    <div className="mt-2 flex flex-wrap justify-center gap-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleSelectStarterPrompt(prompt)}
                          className="min-h-[36px] cursor-pointer rounded-xl border border-[#E9D5FF]/22 bg-[#241044]/90 px-3 py-1.5 text-left text-xs text-[#E9D5FF] transition-colors hover:border-[#FFC66D]/60 hover:text-[#FFF8FC]"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {turns.map((turn) => {
                    const isUser = turn.role === 'user';
                    return (
                      <div
                        key={turn.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <span className="mb-1 px-1 text-[10px] font-medium text-[#E9D5FF]/82">
                          {isUser ? 'You' : 'UNHEARD AI'} ({turn.via}) · {turn.timestamp}
                          {turn.failed ? ' · Not sent (preserved below)' : ''}
                        </span>
                        <div
                          className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            turn.failed
                              ? 'border border-[#FF5252]/55 bg-[#241044]/70 text-[#FFF8FC]/90'
                              : isUser
                                ? 'border border-[#F044A7]/40 bg-[#241044] text-[#FFF8FC]'
                                : 'border border-[#8B5CF6]/35 bg-[#1B0E35] text-[#E9D5FF]'
                          }`}
                        >
                          {turn.text}
                        </div>
                      </div>
                    );
                  })}

                  {liveUserDraft && (
                    <div className="flex flex-col items-end">
                      <span className="mb-1 px-1 text-[10px] font-medium text-[#FFC66D]">
                        You (speaking)...
                      </span>
                      <div className="max-w-[88%] rounded-2xl border border-[#FFC66D]/40 bg-[#241044]/75 px-4 py-2.5 text-sm text-[#E9D5FF] italic">
                        {liveUserDraft}
                      </div>
                    </div>
                  )}

                  {isProcessing && (
                    <div className="flex items-center gap-2 text-xs text-[#E9D5FF]/88">
                      <Loader2
                        className={`h-3.5 w-3.5 text-[#F044A7] ${motionPaused ? '' : 'animate-spin'}`}
                        aria-hidden="true"
                      />
                      <span>UNHEARD AI is processing...</span>
                    </div>
                  )}
                </>
              )}
              <div ref={transcriptEndRef} />
            </div>

            {errorBanner && (
              <div
                role="alert"
                className="mb-3 flex flex-col gap-2.5 rounded-xl border border-[#FF5252]/55 bg-[#130B26] px-3.5 py-3 text-xs text-[#FFE2E0] sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF795C]" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-semibold text-[#FFC66D]">
                      {errorKind ? ERROR_CATEGORY_TITLES[errorKind] : 'Voice or AI Error'}
                    </p>
                    <p className="leading-relaxed">{errorBanner}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                  {voicePhase === 'error' &&
                    errorKind !== 'gemini_quota' &&
                    errorKind !== 'gemini_busy' &&
                    errorKind !== 'unsupported_recognition' && (
                      <button
                        type="button"
                        onClick={() => void handleStartConversation()}
                        className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#FFC66D]/50 bg-[#241044] px-3 py-1 text-[11px] font-semibold text-[#FFC66D] transition-colors hover:border-[#F044A7] hover:text-[#FFF8FC]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Retry Voice
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setErrorKind(null);
                      textInputRef.current?.focus();
                    }}
                    className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center rounded-lg border border-[#E9D5FF]/22 bg-[#241044]/70 px-3 py-1 text-[11px] font-medium text-[#E9D5FF] transition-colors hover:border-[#FFC66D] hover:text-[#FFF8FC]"
                  >
                    Use Text Chat
                  </button>
                </div>
              </div>
            )}

            {infoNote && !errorBanner && (
              <div
                role="status"
                className="mb-3 rounded-xl border border-[#FFC66D]/35 bg-[#130B26] px-3.5 py-2 text-xs text-[#FFC66D]"
              >
                {infoNote}
              </div>
            )}

            {/* Text Conversation Fallback Input */}
            <form onSubmit={handleTextSubmit} className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="ai-companion-text-input" className="sr-only">
                Type a message to the AI companion
              </label>
              <input
                ref={textInputRef}
                id="ai-companion-text-input"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                maxLength={1500}
                placeholder="Type anything—ask a question, tell a joke, or talk about your day..."
                className="min-h-[46px] flex-1 rounded-xl border border-[#E9D5FF]/25 bg-[#130B26] px-4 py-2.5 text-sm text-[#FFF8FC] placeholder:text-[#E9D5FF]/65 focus:border-[#F044A7]"
              />
              <button
                type="submit"
                disabled={!textInput.trim() || isProcessing}
                className="bg-aurora-cta inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-[#130B26] transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>

            {/* Optional Human Connection Bridge */}
            <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-[#E9D5FF]/12 bg-[#130B26]/80 px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <HeartHandshake
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC66D]"
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed text-[#E9D5FF]">
                  If you&apos;d like to talk with a real person too, you can send a private
                  conversation request to the UNHEARD founder. Nothing from this AI chat is shared
                  automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={onTalkToHuman}
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#FFC66D]/50 bg-[#241044] px-4 py-2 text-xs font-semibold text-[#FFC66D] whitespace-nowrap transition-colors hover:border-[#F044A7] hover:text-[#FFF8FC]"
              >
                Talk to a Human
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
