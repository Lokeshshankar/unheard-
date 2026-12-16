import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ambientSoundEngine } from '../audio/ambientSoundEngine';

export interface ComfortSettings {
  reduceMotion: boolean;
  largeText: boolean;
  disableParticles: boolean;
  disable3DBackgrounds: boolean;
  disableAmbientSound: boolean;
  highContrast: boolean;
  simplifiedMode: boolean;
}

interface ComfortContextValue {
  settings: ComfortSettings;
  setSetting: <K extends keyof ComfortSettings>(key: K, value: ComfortSettings[K]) => void;
  toggleSetting: (key: keyof ComfortSettings) => void;
  resetSettings: () => void;
  activeCount: number;
}

const DEFAULT_SETTINGS: ComfortSettings = {
  reduceMotion: false,
  largeText: false,
  disableParticles: false,
  disable3DBackgrounds: false,
  disableAmbientSound: false,
  highContrast: false,
  simplifiedMode: false,
};

const ComfortContext = createContext<ComfortContextValue | null>(null);

export function ComfortProvider({ children }: { children: ReactNode }) {
  const userOverrodeReduceMotionRef = useRef(false);

  const [settings, setSettings] = useState<ComfortSettings>(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
      ...DEFAULT_SETTINGS,
      reduceMotion: prefersReduced,
    };
  });

  // Respect live OS reduced-motion preference changes when user hasn't explicitly overridden
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      if (userOverrodeReduceMotionRef.current) return;
      setSettings((prev) => ({ ...prev, reduceMotion: e.matches }));
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Apply root CSS utility classes cleanly and sync audio comfort lock
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('comfort-reduce-motion', settings.reduceMotion || settings.simplifiedMode);
    root.classList.toggle('comfort-large-text', settings.largeText);
    root.classList.toggle('comfort-high-contrast', settings.highContrast);
    root.classList.toggle('comfort-simplified', settings.simplifiedMode);

    ambientSoundEngine.setDisabledByComfort(settings.disableAmbientSound);
  }, [settings]);

  const setSetting = useCallback(
    <K extends keyof ComfortSettings>(key: K, value: ComfortSettings[K]) => {
      if (key === 'reduceMotion') {
        userOverrodeReduceMotionRef.current = true;
      }
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const toggleSetting = useCallback((key: keyof ComfortSettings) => {
    if (key === 'reduceMotion') {
      userOverrodeReduceMotionRef.current = true;
    }
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const resetSettings = useCallback(() => {
    userOverrodeReduceMotionRef.current = false;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSettings({
      ...DEFAULT_SETTINGS,
      reduceMotion: prefersReduced,
    });
  }, []);

  const activeCount = useMemo(
    () => Object.values(settings).filter(Boolean).length,
    [settings]
  );

  const value = useMemo<ComfortContextValue>(
    () => ({
      settings,
      setSetting,
      toggleSetting,
      resetSettings,
      activeCount,
    }),
    [settings, setSetting, toggleSetting, resetSettings, activeCount]
  );

  return <ComfortContext.Provider value={value}>{children}</ComfortContext.Provider>;
}

export function useComfort(): ComfortContextValue {
  const ctx = useContext(ComfortContext);
  if (!ctx) {
    throw new Error('useComfort must be used inside a ComfortProvider');
  }
  return ctx;
}
