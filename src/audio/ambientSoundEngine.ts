export type SoundCategoryId = 'ambient' | 'rain' | 'ocean' | 'forest' | 'wind';

export interface SoundCategoryInfo {
  id: SoundCategoryId;
  label: string;
  description: string;
}

export const SOUND_CATEGORIES: SoundCategoryInfo[] = [
  {
    id: 'ambient',
    label: 'Calm Ambient Music',
    description: 'Soft felt piano & warm harmonic pads',
  },
  {
    id: 'rain',
    label: 'Gentle Rain',
    description: 'Steady muted rainfall & soft droplets',
  },
  {
    id: 'ocean',
    label: 'Ocean Waves',
    description: 'Slow shoreline swells rising and receding',
  },
  {
    id: 'forest',
    label: 'Forest Atmosphere',
    description: 'Canopy breeze & gentle wooden chimes',
  },
  {
    id: 'wind',
    label: 'Soft Wind',
    description: 'Airy night breeze through open hills',
  },
];

export interface AudioMetrics {
  active: boolean;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

export interface AudioUiSnapshot {
  isOn: boolean;
  isMuted: boolean;
  volume: number; // 0..1
  category: SoundCategoryId;
  disabledByComfort: boolean;
  storageConsent: boolean;
  savedOnPreference: boolean;
  supported: boolean;
}

const STORAGE_KEY = 'unheard_audio_pref_v1';

interface StoredAudioPrefs {
  soundOn: boolean;
  muted: boolean;
  volume: number;
  category?: SoundCategoryId;
}

function isValidCategory(val: unknown): val is SoundCategoryId {
  return val === 'ambient' || val === 'rain' || val === 'ocean' || val === 'forest' || val === 'wind';
}

function readStoredPrefs(): StoredAudioPrefs | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAudioPrefs>;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.min(1, Math.max(0, parsed.volume))
        : 0.45;
    return {
      soundOn: Boolean(parsed.soundOn),
      muted: Boolean(parsed.muted),
      volume,
      category: isValidCategory(parsed.category) ? parsed.category : 'ambient',
    };
  } catch {
    return null;
  }
}

// Calm emotional ambient chord progression: Cmaj9 -> Am9 -> Fmaj9 -> G6sus4
const AMBIENT_CHORDS: Array<{
  pad: number[];
  piano: number[];
}> = [
  {
    pad: [130.81, 196.0, 246.94, 293.66],
    piano: [329.63, 392.0, 493.88, 587.33, 659.25],
  },
  {
    pad: [110.0, 164.81, 220.0, 246.94],
    piano: [261.63, 329.63, 392.0, 493.88, 523.25],
  },
  {
    pad: [87.31, 174.61, 220.0, 261.63],
    piano: [261.63, 329.63, 392.0, 440.0, 523.25],
  },
  {
    pad: [98.0, 146.83, 196.0, 246.94],
    piano: [293.66, 329.63, 392.0, 493.88, 587.33],
  },
];

// Gentle pentatonic wooden chime notes for Forest Atmosphere
const FOREST_CHIME_NOTES = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

function createSeamlessPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
    b6 = white * 0.115926;
  }

  // Softly crossfade tail to head for seamless looping
  const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const endIdx = length - fadeSamples + i;
    data[i] = data[i] * t + data[endIdx] * (1 - t);
  }

  return buffer;
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;

  // Ambient music nodes
  private musicBus: GainNode | null = null;
  private padBus: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padOscGains: GainNode[] = [];

  // Nature buses (rain / ocean / forest / wind)
  private noiseBuffer: AudioBuffer | null = null;
  private rainBus: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private oceanBus: GainNode | null = null;
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanSwellLfo: OscillatorNode | null = null;
  private forestBus: GainNode | null = null;
  private forestSource: AudioBufferSourceNode | null = null;
  private windBus: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windLfo: OscillatorNode | null = null;

  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private barLevels: number[] = new Array(12).fill(0);
  private schedulerId: number | null = null;
  private chordIndex = 0;
  private noteStep = 0;

  private isOn = false;
  private isMuted = false;
  private volume = 0.45;
  private category: SoundCategoryId = 'ambient';
  private disabledByComfort = false;
  private storageConsent = false;
  private savedOnPreference = false;
  private subscribers = new Set<(snap: AudioUiSnapshot) => void>();

  private metrics: AudioMetrics = {
    active: false,
    bass: 0,
    mid: 0,
    treble: 0,
    energy: 0,
  };

  constructor() {
    const saved = readStoredPrefs();
    if (saved) {
      this.storageConsent = true;
      this.savedOnPreference = saved.soundOn;
      this.isMuted = saved.muted;
      this.volume = saved.volume;
      if (saved.category) {
        this.category = saved.category;
      }
    }
  }

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    return Boolean(w.AudioContext || w.webkitAudioContext);
  }

  public getSnapshot(): AudioUiSnapshot {
    return {
      isOn: this.isOn,
      isMuted: this.isMuted,
      volume: this.volume,
      category: this.category,
      disabledByComfort: this.disabledByComfort,
      storageConsent: this.storageConsent,
      savedOnPreference: this.savedOnPreference,
      supported: this.isSupported(),
    };
  }

  public subscribe(listener: (snap: AudioUiSnapshot) => void): () => void {
    this.subscribers.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.subscribers.forEach((cb) => cb(snap));
    this.persistIfConsented();
  }

  private persistIfConsented(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.storageConsent) {
        window.localStorage.removeItem(STORAGE_KEY);
        return;
      }
      const payload: StoredAudioPrefs = {
        soundOn: this.isOn || this.savedOnPreference,
        muted: this.isMuted,
        volume: this.volume,
        category: this.category,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private browsing errors gracefully.
    }
  }

  public setStorageConsent(consented: boolean): void {
    this.storageConsent = consented;
    if (!consented) {
      this.savedOnPreference = false;
    } else {
      this.savedOnPreference = this.isOn;
    }
    this.emit();
  }

  public setDisabledByComfort(disabled: boolean): void {
    if (this.disabledByComfort === disabled) return;
    this.disabledByComfort = disabled;
    if (disabled && this.isOn) {
      this.turnOff();
      return;
    }
    this.emit();
  }

  public setCategory(nextCategory: SoundCategoryId): void {
    if (this.category === nextCategory) return;
    this.category = nextCategory;
    this.updateCategoryMix();
    this.emit();
  }

  private updateCategoryMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const buses: Array<[GainNode | null, SoundCategoryId]> = [
      [this.musicBus, 'ambient'],
      [this.rainBus, 'rain'],
      [this.oceanBus, 'ocean'],
      [this.forestBus, 'forest'],
      [this.windBus, 'wind'],
    ];
    buses.forEach(([bus, id]) => {
      if (!bus) return;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(this.category === id ? 1.0 : 0.0, now, 0.28);
    });
  }

  private ensureGraph(): boolean {
    if (!this.isSupported()) return false;
    if (this.ctx) return true;

    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = w.AudioContext || w.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.86;
    this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // 1. Calm Ambient Music Bus
    const musicBus = ctx.createGain();
    musicBus.gain.value = this.category === 'ambient' ? 1 : 0;

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 460;
    padFilter.Q.value = 0.7;

    const padBus = ctx.createGain();
    padBus.gain.value = 0.44;

    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 0.085;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfoOsc.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfoOsc.start();

    padBus.connect(padFilter);
    padFilter.connect(musicBus);

    const pianoBus = ctx.createGain();
    pianoBus.gain.value = 0.56;

    const pianoFilter = ctx.createBiquadFilter();
    pianoFilter.type = 'lowpass';
    pianoFilter.frequency.value = 1450;

    const delayNode = ctx.createDelay(2.0);
    delayNode.delayTime.value = 0.42;
    const feedbackGain = ctx.createGain();
    feedbackGain.gain.value = 0.36;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 920;

    pianoBus.connect(pianoFilter);
    pianoFilter.connect(musicBus);
    pianoFilter.connect(delayNode);
    delayNode.connect(delayFilter);
    delayFilter.connect(feedbackGain);
    feedbackGain.connect(delayNode);
    delayFilter.connect(musicBus);
    musicBus.connect(analyser);

    const initialPad = AMBIENT_CHORDS[0].pad;
    this.padOscs = [];
    this.padOscGains = [];
    initialPad.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = idx % 2 === 0 ? -4 : 5;

      const gain = ctx.createGain();
      gain.gain.value = idx === 0 ? 0.28 : 0.17;
      osc.connect(gain);
      gain.connect(padBus);
      osc.start();

      this.padOscs.push(osc);
      this.padOscGains.push(gain);
    });

    // Shared seamless pink noise buffer for nature atmospheres
    const noiseBuffer = createSeamlessPinkNoiseBuffer(ctx, 4.5);
    this.noiseBuffer = noiseBuffer;

    // 2. Gentle Rain Bus
    const rainBus = ctx.createGain();
    rainBus.gain.value = this.category === 'rain' ? 1 : 0;
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 420;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 2800;
    const rainLevel = ctx.createGain();
    rainLevel.gain.value = 1.45;
    rainSource.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(rainLevel);
    rainLevel.connect(rainBus);
    rainBus.connect(analyser);
    rainSource.start();

    // 3. Ocean Waves Bus (slow LFO-driven surf swell)
    const oceanBus = ctx.createGain();
    oceanBus.gain.value = this.category === 'ocean' ? 1 : 0;
    const oceanSource = ctx.createBufferSource();
    oceanSource.buffer = noiseBuffer;
    oceanSource.loop = true;
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 540;
    const oceanSwellGain = ctx.createGain();
    oceanSwellGain.gain.value = 1.1;
    const oceanSwellLfo = ctx.createOscillator();
    oceanSwellLfo.type = 'sine';
    oceanSwellLfo.frequency.value = 0.11; // ~9-second wave cycle
    const oceanSwellDepth = ctx.createGain();
    oceanSwellDepth.gain.value = 0.65;
    const oceanFilterDepth = ctx.createGain();
    oceanFilterDepth.gain.value = 320;
    oceanSwellLfo.connect(oceanSwellDepth);
    oceanSwellDepth.connect(oceanSwellGain.gain);
    oceanSwellLfo.connect(oceanFilterDepth);
    oceanFilterDepth.connect(oceanFilter.frequency);
    oceanSwellLfo.start();

    oceanSource.connect(oceanFilter);
    oceanFilter.connect(oceanSwellGain);
    oceanSwellGain.connect(oceanBus);
    oceanBus.connect(analyser);
    oceanSource.start();

    // 4. Forest Atmosphere Bus (warm rustle + scheduled wood chimes)
    const forestBus = ctx.createGain();
    forestBus.gain.value = this.category === 'forest' ? 1 : 0;
    const forestSource = ctx.createBufferSource();
    forestSource.buffer = noiseBuffer;
    forestSource.loop = true;
    const forestBp = ctx.createBiquadFilter();
    forestBp.type = 'bandpass';
    forestBp.frequency.value = 680;
    forestBp.Q.value = 0.65;
    const forestLevel = ctx.createGain();
    forestLevel.gain.value = 0.85;
    forestSource.connect(forestBp);
    forestBp.connect(forestLevel);
    forestLevel.connect(forestBus);
    forestBus.connect(analyser);
    forestSource.start();

    // 5. Soft Wind Bus (sweeping airy breeze)
    const windBus = ctx.createGain();
    windBus.gain.value = this.category === 'wind' ? 1 : 0;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.value = 290;
    windBp.Q.value = 1.8;
    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.09;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 125;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windBp.frequency);
    windLfo.start();
    const windLevel = ctx.createGain();
    windLevel.gain.value = 1.6;
    windSource.connect(windBp);
    windBp.connect(windLevel);
    windLevel.connect(windBus);
    windBus.connect(analyser);
    windSource.start();

    analyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.masterGain = masterGain;
    this.analyser = analyser;
    this.musicBus = musicBus;
    this.padBus = padBus;
    this.pianoBus = pianoBus;
    this.padFilter = padFilter;
    this.lfoOsc = lfoOsc;
    this.lfoGain = lfoGain;
    this.rainBus = rainBus;
    this.rainSource = rainSource;
    this.oceanBus = oceanBus;
    this.oceanSource = oceanSource;
    this.oceanSwellLfo = oceanSwellLfo;
    this.forestBus = forestBus;
    this.forestSource = forestSource;
    this.windBus = windBus;
    this.windSource = windSource;
    this.windLfo = windLfo;

    return true;
  }

  private applyEffectiveGain(immediate = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target =
      this.isOn && !this.isMuted && !this.disabledByComfort ? this.volume * 0.72 : 0;
    this.masterGain.gain.cancelScheduledValues(now);
    if (immediate) {
      this.masterGain.gain.setValueAtTime(target, now);
    } else {
      this.masterGain.gain.setTargetAtTime(target, now, 0.08);
    }
  }

  private scheduleFeltPianoNote(freq: number, velocity = 0.14): void {
    if (!this.ctx || !this.pianoBus || !this.isOn || this.isMuted) return;
    const now = this.ctx.currentTime;

    const oscFundamental = this.ctx.createOscillator();
    oscFundamental.type = 'sine';
    oscFundamental.frequency.setValueAtTime(freq, now);

    const oscWarmOver = this.ctx.createOscillator();
    oscWarmOver.type = 'triangle';
    oscWarmOver.frequency.setValueAtTime(freq * 2, now);

    const noteGain = this.ctx.createGain();
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(velocity, now + 0.045);
    noteGain.gain.exponentialRampToValueAtTime(0.0008, now + 4.8);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.18, now);

    oscFundamental.connect(noteGain);
    oscWarmOver.connect(overGain);
    overGain.connect(noteGain);
    noteGain.connect(this.pianoBus);

    oscFundamental.start(now);
    oscWarmOver.start(now);
    oscFundamental.stop(now + 5.0);
    oscWarmOver.stop(now + 5.0);
  }

  private scheduleRainDroplet(): void {
    if (!this.ctx || !this.rainBus || !this.isOn || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = 680 + Math.random() * 920;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.4, now + 0.07);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.14);

    osc.connect(g);
    g.connect(this.rainBus);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private scheduleForestChime(freq: number): void {
    if (!this.ctx || !this.forestBus || !this.isOn || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 3.2);

    osc.connect(g);
    g.connect(this.forestBus);
    osc.start(now);
    osc.stop(now + 3.4);
  }

  private startSequencer(): void {
    if (this.schedulerId !== null) return;

    const tickMusic = () => {
      if (!this.ctx || !this.isOn) return;
      const now = this.ctx.currentTime;

      if (this.category === 'ambient') {
        if (this.noteStep % 4 === 0) {
          const chord = AMBIENT_CHORDS[this.chordIndex % AMBIENT_CHORDS.length];
          chord.pad.forEach((freq, idx) => {
            const osc = this.padOscs[idx];
            if (osc) {
              osc.frequency.cancelScheduledValues(now);
              osc.frequency.setTargetAtTime(freq, now, 1.4);
            }
          });
          this.scheduleFeltPianoNote(chord.piano[0], 0.13);
          this.chordIndex = (this.chordIndex + 1) % AMBIENT_CHORDS.length;
        } else {
          const activeChord =
            AMBIENT_CHORDS[(this.chordIndex - 1 + AMBIENT_CHORDS.length) % AMBIENT_CHORDS.length];
          const noteChoices = activeChord.piano;
          const pick = noteChoices[(this.noteStep * 2 + this.chordIndex) % noteChoices.length];
          if (this.noteStep % 2 === 1 || Math.random() > 0.35) {
            this.scheduleFeltPianoNote(pick, 0.095);
          }
        }
      } else if (this.category === 'rain') {
        this.scheduleRainDroplet();
      } else if (this.category === 'forest' && this.noteStep % 2 === 0) {
        const chime =
          FOREST_CHIME_NOTES[(this.noteStep * 3) % FOREST_CHIME_NOTES.length];
        this.scheduleForestChime(chime);
      }

      this.noteStep += 1;
    };

    tickMusic();
    this.schedulerId = window.setInterval(tickMusic, 2200);
  }

  private stopSequencer(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  public async turnOn(optionalCategory?: SoundCategoryId): Promise<boolean> {
    if (this.disabledByComfort) return false;
    if (optionalCategory) {
      this.category = optionalCategory;
    }
    if (!this.ensureGraph() || !this.ctx) return false;
    try {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch {
      return false;
    }
    this.isOn = true;
    this.isMuted = false;
    this.savedOnPreference = true;
    this.updateCategoryMix();
    this.applyEffectiveGain(false);
    this.startSequencer();
    this.emit();
    return true;
  }

  public turnOff(): void {
    this.isOn = false;
    this.savedOnPreference = false;
    this.stopSequencer();
    this.applyEffectiveGain(true);
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
    this.resetMetrics();
    this.emit();
  }

  public async toggleOnOff(): Promise<void> {
    if (this.isOn) {
      this.turnOff();
    } else {
      await this.turnOn();
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.applyEffectiveGain(true);
      this.resetMetrics();
    } else if (this.isOn && !this.disabledByComfort) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.applyEffectiveGain(false);
    }
    this.emit();
  }

  public async toggleMute(): Promise<void> {
    if (!this.isOn) {
      await this.turnOn();
      return;
    }
    this.setMuted(!this.isMuted);
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.min(1, Math.max(0, nextVolume));
    this.volume = clamped;
    if (clamped > 0 && this.isMuted && this.isOn) {
      this.isMuted = false;
    }
    this.applyEffectiveGain(false);
    this.emit();
  }

  private resetMetrics(): void {
    this.metrics.active = false;
    this.metrics.bass = 0;
    this.metrics.mid = 0;
    this.metrics.treble = 0;
    this.metrics.energy = 0;
    this.barLevels.fill(0);
  }

  public sampleMetrics(): AudioMetrics {
    if (
      !this.isOn ||
      this.isMuted ||
      this.disabledByComfort ||
      !this.analyser ||
      !this.freqData ||
      this.ctx?.state !== 'running'
    ) {
      this.metrics.active = false;
      this.metrics.bass = 0;
      this.metrics.mid = 0;
      this.metrics.treble = 0;
      this.metrics.energy = 0;
      return this.metrics;
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const data = this.freqData;
    const len = data.length;

    let bassSum = 0;
    let bassCount = 0;
    let midSum = 0;
    let midCount = 0;
    let trebleSum = 0;
    let trebleCount = 0;

    for (let i = 0; i < len; i++) {
      const val = data[i] / 255;
      if (i <= 3) {
        bassSum += val;
        bassCount++;
      } else if (i <= 16) {
        midSum += val;
        midCount++;
      } else if (i <= 56) {
        trebleSum += val;
        trebleCount++;
      }
    }

    const rawBass = bassCount > 0 ? bassSum / bassCount : 0;
    const rawMid = midCount > 0 ? midSum / midCount : 0;
    const rawTreble = trebleCount > 0 ? trebleSum / trebleCount : 0;

    const bass = Math.min(1, rawBass * 1.45);
    const mid = Math.min(1, rawMid * 1.85);
    const treble = Math.min(1, rawTreble * 2.6);
    const energy = Math.min(1, bass * 0.42 + mid * 0.4 + treble * 0.18);

    this.metrics.active = true;
    this.metrics.bass = bass;
    this.metrics.mid = mid;
    this.metrics.treble = treble;
    this.metrics.energy = energy;
    return this.metrics;
  }

  public sampleSpectrumBars(outBars: number[]): void {
    const count = outBars.length;
    if (
      !this.isOn ||
      this.isMuted ||
      this.disabledByComfort ||
      !this.analyser ||
      !this.freqData ||
      this.ctx?.state !== 'running'
    ) {
      for (let i = 0; i < count; i++) outBars[i] = 0;
      return;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const maxUsefulBin = Math.min(this.freqData.length, 18);
    for (let i = 0; i < count; i++) {
      const binPos = (i / Math.max(count - 1, 1)) * (maxUsefulBin - 1);
      const lo = Math.floor(binPos);
      const hi = Math.min(maxUsefulBin - 1, lo + 1);
      const frac = binPos - lo;
      const val =
        ((this.freqData[lo] * (1 - frac) + this.freqData[hi] * frac) / 255) * (1.8 + i * 0.14);
      outBars[i] = Math.min(1, val);
    }
  }

  public dispose(): void {
    this.stopSequencer();
    this.padOscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {}
    });
    this.padOscGains.forEach((g) => g.disconnect());
    const stopNode = (node: { stop?: () => void; disconnect: () => void } | null) => {
      if (!node) return;
      try {
        node.stop?.();
        node.disconnect();
      } catch {}
    };
    stopNode(this.lfoOsc);
    stopNode(this.rainSource);
    stopNode(this.oceanSource);
    stopNode(this.oceanSwellLfo);
    stopNode(this.forestSource);
    stopNode(this.windSource);
    stopNode(this.windLfo);
    try {
      this.lfoGain?.disconnect();
      this.padFilter?.disconnect();
      this.padBus?.disconnect();
      this.pianoBus?.disconnect();
      this.musicBus?.disconnect();
      this.rainBus?.disconnect();
      this.oceanBus?.disconnect();
      this.forestBus?.disconnect();
      this.windBus?.disconnect();
      this.analyser?.disconnect();
      this.masterGain?.disconnect();
      void this.ctx?.close().catch(() => {});
    } catch {}
    this.padOscs = [];
    this.padOscGains = [];
    this.noiseBuffer = null;
    this.ctx = null;
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
