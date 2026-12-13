import type { ExecutionSpeed, ExecutionStatus, LevelTheme } from '../types';
import { AmbienceEngine } from './AmbienceEngine';
import { AudioBus } from './AudioBus';
import { NoiseBank, type NoiseColor } from './NoiseBank';

export interface SoundManagerOptions {
  sfxEnabled?: boolean;
  musicEnabled?: boolean;
  autoUnlock?: boolean;
}

export type StepSurface = 'grass' | 'tall_grass' | 'stone' | 'wood' | 'beach';
export type CollectVisual = 'fish' | 'yarn' | 'star' | 'drop';
export type CollectBurstVisual = 'fish' | 'yarn' | 'star';
export type TurnDirection = 'left' | 'right';
export type MeowMood = 'call' | 'happy' | 'oops' | 'curious';
export type AlertKind = 'bark' | 'distracted';
export type BlockEventKind = 'snap' | 'unsnap' | 'delete' | 'edit';
export type UiClickKind = 'default' | 'run' | 'reset' | 'hint' | 'camera' | 'hardcore' | 'tab';

/** Escala pentatônica crescente de Dó Maior: C5, D5, E5, G5, A5, C6, D6, E6. */
export const COLLECT_PENTATONIC_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51,
] as const;

const MUSIC_LOOKAHEAD_MS = 120;
const MUSIC_SCHEDULE_AHEAD_SEC = 0.28;
const MUSIC_FADE_SEC = 0.025;
const PITCH_VARIATION_RATIO = 0.07; // ±7% micro-variação orgânica

// Frequências musicais de referência (Hz)
const N = {
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
  G6: 1567.98,
} as const;

interface BiomeScore {
  bpm: number;
  melodyVoice: 'marimba' | 'kalimba' | 'island' | 'celesta';
  bassVoice: 'warm' | 'pizzicato';
  /** 32 passos em colcheias (0 = pausa) para melodia leve e não-cansativa. */
  melody: ReadonlyArray<number>;
  /** 32 passos de baixo suave (0 = pausa). */
  bass: ReadonlyArray<number>;
  /** Notas de brilho opcional em alguns passos (ex.: celesta noturna ou harmonia suave). */
  sparkle: ReadonlyArray<number>;
}

const BIOME_SCORES: Record<LevelTheme, BiomeScore> = {
  // Prado — Dó Maior alegre em marimba macia
  meadow: {
    bpm: 104,
    melodyVoice: 'marimba',
    bassVoice: 'warm',
    melody: [
      N.C5, 0, N.E5, 0, N.G5, 0, N.E5, N.D5,
      N.C5, 0, 0, N.D5, N.E5, 0, 0, 0,
      N.A5, 0, N.G5, 0, N.E5, 0, N.G5, 0,
      N.D5, 0, N.E5, 0, N.C5, 0, 0, 0,
    ],
    bass: [
      N.C3, 0, 0, 0, N.G3, 0, 0, 0,
      N.A3, 0, 0, 0, N.G3, 0, 0, 0,
      N.F3, 0, 0, 0, N.C4, 0, 0, 0,
      N.G3, 0, 0, 0, N.C3, 0, 0, 0,
    ],
    sparkle: [
      0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, N.G5, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, N.E5, 0, 0, 0,
    ],
  },

  // Parque — Sol Maior dourado e acolhedor em kalimba quente
  park: {
    bpm: 98,
    melodyVoice: 'kalimba',
    bassVoice: 'warm',
    melody: [
      N.G4, 0, N.B4, 0, N.D5, 0, N.E5, 0,
      N.D5, 0, N.B4, 0, N.A4, 0, 0, 0,
      N.B4, 0, N.D5, 0, N.G5, 0, N.E5, N.D5,
      N.B4, 0, N.A4, 0, N.G4, 0, 0, 0,
    ],
    bass: [
      N.G3, 0, 0, 0, N.D3, 0, 0, 0,
      N.E3, 0, 0, 0, N.D3, 0, 0, 0,
      N.C3, 0, 0, 0, N.G3, 0, 0, 0,
      N.D3, 0, 0, 0, N.G3, 0, 0, 0,
    ],
    sparkle: [
      0, 0, 0, 0, N.G5, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, N.B5, 0, 0, 0,
      0, 0, 0, 0, N.D5, 0, 0, 0,
    ],
  },

  // Praia — Fá Maior com balanço suave e leve síncope costeira
  beach: {
    bpm: 94,
    melodyVoice: 'island',
    bassVoice: 'warm',
    melody: [
      N.F5, 0, 0, N.A5, 0, N.G5, N.F5, 0,
      N.D5, 0, 0, N.F5, 0, N.C5, 0, 0,
      N.F5, 0, 0, N.A5, N.C6, 0, N.A5, 0,
      N.G5, 0, N.A5, 0, N.F5, 0, 0, 0,
    ],
    bass: [
      N.F3, 0, 0, N.C4, 0, 0, N.F3, 0,
      N.D3, 0, 0, N.A3, 0, 0, N.C3, 0,
      N.F3, 0, 0, N.C4, 0, 0, N.D3, 0,
      N.C3, 0, 0, N.G3, 0, 0, N.F3, 0,
    ],
    sparkle: [
      0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, N.A5, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, N.C6, 0, 0, 0,
    ],
  },

  // Noite — Lá Dórico furtivo em pizzicato + celesta mágica
  night: {
    bpm: 92,
    melodyVoice: 'celesta',
    bassVoice: 'pizzicato',
    melody: [
      N.A4, 0, N.C5, 0, N.E5, 0, N.Fs5, 0,
      N.E5, 0, 0, N.D5, N.C5, 0, 0, 0,
      N.D5, 0, N.E5, 0, N.G5, 0, N.Fs5, 0,
      N.E5, 0, N.C5, 0, N.A4, 0, 0, 0,
    ],
    bass: [
      N.A3, 0, N.E3, 0, N.A3, 0, 0, 0,
      N.G3, 0, N.D3, 0, N.E3, 0, 0, 0,
      N.D3, 0, N.A3, 0, N.G3, 0, N.Fs4 * 0.5, 0,
      N.E3, 0, N.G3, 0, N.A3, 0, 0, 0,
    ],
    sparkle: [
      0, 0, 0, 0, 0, 0, N.A5, 0,
      0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, N.B5, 0, 0, 0,
      0, 0, 0, 0, N.E5, 0, 0, 0,
    ],
  },
};

/**
 * Motor completo de áudio procedural (0 KB de arquivos externos) do Gatinho Aventureiro 3D.
 * - Controles independentes de SFX e Música & Ambiente (ligados por padrão!).
 * - Master Bus com compressor anti-clipping, ducking (-6 dB) e auto-unlock no 1º gesto.
 * - Micro-variação de pitch (±7%), escala pentatônica de combos e foley por superfície.
 * - Trilha aconchegante + paisagem sonora viva (AmbienceEngine) por bioma que reagem a IDLE vs RUNNING e velocidade.
 */
export class SoundManager {
  private readonly bus: AudioBus;
  private readonly noiseBank = new NoiseBank(2);
  private readonly ambience: AmbienceEngine;
  private readonly unbindVisibility: () => void;

  private sfxEnabled: boolean;
  private musicEnabled: boolean;
  private theme: LevelTheme = 'meadow';
  private executionStatus: ExecutionStatus = 'IDLE';
  private executionSpeed: ExecutionSpeed = 'normal';
  private comboStep = 0;
  private disposed = false;

  // Estado do sequenciador musical leve (lookahead)
  private musicTimerId: ReturnType<typeof setInterval> | null = null;
  private nextMusicStepTime = 0;
  private musicStepIndex = 0;

  constructor(options?: boolean | SoundManagerOptions) {
    if (typeof options === 'boolean') {
      // Retrocompatibilidade com `new SoundManager(initialMuted)`
      this.sfxEnabled = !options;
      this.musicEnabled = !options;
    } else {
      this.sfxEnabled = options?.sfxEnabled ?? true;
      this.musicEnabled = options?.musicEnabled ?? true;
    }

    const autoUnlock = typeof options === 'object' ? (options.autoUnlock ?? true) : true;

    this.bus = new AudioBus({
      sfxEnabled: this.sfxEnabled,
      musicEnabled: this.musicEnabled,
    });
    this.ambience = new AmbienceEngine(this.bus, { initialTheme: this.theme });

    this.unbindVisibility = this.bus.onVisibilityChange((hidden) => {
      if (hidden) {
        this.stopMusicLoop();
        this.ambience.stop();
      } else if (this.musicEnabled && this.bus.isUnlocked() && !this.disposed) {
        this.startMusicLoop();
        this.ambience.start();
      }
    });

    if (autoUnlock) {
      this.bus.bindAutoUnlock(() => this.handleUnlocked());
    }
  }

  // ---------------------------------------------------------------------------
  // Controles independentes (SFX & Música) + Retrocompatibilidade
  // ---------------------------------------------------------------------------

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    this.bus.setSfxEnabled(enabled);
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.bus.setMusicEnabled(enabled, MUSIC_FADE_SEC);

    if (!enabled) {
      this.stopMusicLoop();
      this.ambience.stop();
      return;
    }

    if (this.bus.isUnlocked() && !this.bus.isHidden() && !this.disposed) {
      this.applyExecutionMusicMix();
      this.startMusicLoop();
      this.ambience.start();
    }
  }

  /**
   * Retrocompatibilidade: retorna true apenas quando ambos SFX e Música estão desligados.
   */
  public isMuted(): boolean {
    return !this.sfxEnabled && !this.musicEnabled;
  }

  /**
   * Retrocompatibilidade: muta ou desmuta simultaneamente SFX e Música.
   */
  public setMuted(muted: boolean): void {
    this.setSfxEnabled(!muted);
    this.setMusicEnabled(!muted);
  }

  public getComboStep(): number {
    return this.comboStep;
  }

  public getTheme(): LevelTheme {
    return this.theme;
  }

  public getExecutionStatus(): ExecutionStatus {
    return this.executionStatus;
  }

  public getExecutionSpeed(): ExecutionSpeed {
    return this.executionSpeed;
  }

  public getAudioBus(): AudioBus {
    return this.bus;
  }

  public getAmbienceEngine(): AmbienceEngine {
    return this.ambience;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopMusicLoop();
    this.ambience.dispose();
    this.unbindVisibility();
    this.noiseBank.clear();
    this.bus.dispose();
  }

  // ---------------------------------------------------------------------------
  // Estado do Jogo: Velocidade, Tema e Execução
  // ---------------------------------------------------------------------------

  public setExecutionSpeed(speed: ExecutionSpeed): void {
    this.executionSpeed = speed;
  }

  public setTheme(theme: LevelTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.musicStepIndex = 0;
    this.ambience.setTheme(theme);

    if (this.musicEnabled && this.bus.isUnlocked() && !this.bus.isHidden() && !this.disposed) {
      if (!this.ambience.isRunning()) {
        this.ambience.start();
      }
    }
  }

  public setExecutionState(status: ExecutionStatus, speed?: ExecutionSpeed): void {
    this.executionStatus = status;
    if (speed !== undefined) {
      this.executionSpeed = speed;
    }
    this.applyExecutionMusicMix();
  }

  // ---------------------------------------------------------------------------
  // Combos Pentatônicos de Coleta
  // ---------------------------------------------------------------------------

  public resetCombo(): void {
    this.comboStep = 0;
  }

  public playCollect(visual: CollectVisual = 'fish'): void {
    const idx = Math.min(this.comboStep, COLLECT_PENTATONIC_HZ.length - 1);
    const freq = COLLECT_PENTATONIC_HZ[idx]!;
    this.comboStep = Math.min(this.comboStep + 1, COLLECT_PENTATONIC_HZ.length - 1);

    this.scheduleCollectNote(visual, freq, 0);
  }

  public playCollectBurst(count: number, visual: CollectBurstVisual = 'fish'): void {
    const safeCount = Math.max(0, Math.min(Math.floor(count), 12));
    for (let i = 0; i < safeCount; i += 1) {
      const idx = Math.min(this.comboStep, COLLECT_PENTATONIC_HZ.length - 1);
      const freq = COLLECT_PENTATONIC_HZ[idx]!;
      this.comboStep = Math.min(this.comboStep + 1, COLLECT_PENTATONIC_HZ.length - 1);
      this.scheduleCollectNote(visual, freq, i * 0.07);
    }
  }

  // ---------------------------------------------------------------------------
  // Foley de Movimento & Ações do Gatinho
  // ---------------------------------------------------------------------------

  public playStep(surface: StepSurface = 'grass'): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();

    switch (surface) {
      case 'stone': {
        this.playOscTone({
          freq: this.varyPitch(410),
          endFreq: this.varyPitch(250),
          durationSec: 0.042 * scale,
          type: 'triangle',
          volume: 0.095,
        });
        this.playNoiseBurst({
          color: 'white',
          durationSec: 0.025 * scale,
          volume: 0.04,
          filterType: 'highpass',
          filterFreq: this.varyPitch(2200),
          q: 1.0,
        });
        break;
      }

      case 'wood': {
        this.playOscTone({
          freq: this.varyPitch(290),
          endFreq: this.varyPitch(185),
          durationSec: 0.055 * scale,
          type: 'triangle',
          volume: 0.11,
        });
        this.playOscTone({
          freq: this.varyPitch(590),
          endFreq: this.varyPitch(440),
          durationSec: 0.032 * scale,
          type: 'sine',
          volume: 0.045,
        });
        this.playNoiseBurst({
          color: 'brown',
          durationSec: 0.035 * scale,
          volume: 0.045,
          filterType: 'lowpass',
          filterFreq: 950,
          q: 1.0,
        });
        break;
      }

      case 'tall_grass': {
        this.playOscTone({
          freq: this.varyPitch(215),
          endFreq: this.varyPitch(148),
          durationSec: 0.055 * scale,
          type: 'sine',
          volume: 0.075,
        });
        this.playNoiseBurst({
          color: 'pink',
          durationSec: 0.08 * scale,
          volume: 0.065,
          filterType: 'bandpass',
          filterFreq: this.varyPitch(2350),
          endFilterFreq: this.varyPitch(1650),
          q: 1.6,
        });
        break;
      }

      case 'beach': {
        this.playOscTone({
          freq: this.varyPitch(195),
          endFreq: this.varyPitch(130),
          durationSec: 0.052 * scale,
          type: 'sine',
          volume: 0.07,
        });
        this.playNoiseBurst({
          color: 'pink',
          durationSec: 0.07 * scale,
          volume: 0.06,
          filterType: 'bandpass',
          filterFreq: this.varyPitch(1850),
          endFilterFreq: this.varyPitch(1200),
          q: 0.9,
        });
        break;
      }

      case 'grass':
      default: {
        this.playOscTone({
          freq: this.varyPitch(245),
          endFreq: this.varyPitch(165),
          durationSec: 0.052 * scale,
          type: 'triangle',
          volume: 0.085,
        });
        this.playNoiseBurst({
          color: 'pink',
          durationSec: 0.048 * scale,
          volume: 0.045,
          filterType: 'bandpass',
          filterFreq: this.varyPitch(1450),
          q: 1.2,
        });
        break;
      }
    }
  }

  public playTurn(direction: TurnDirection = 'right'): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();
    const pan = direction === 'left' ? -0.25 : 0.25;
    const startTone = direction === 'left' ? 430 : 370;
    const endTone = direction === 'left' ? 360 : 445;

    this.playNoiseBurst({
      color: 'pink',
      durationSec: 0.095 * scale,
      volume: 0.055,
      filterType: 'bandpass',
      filterFreq: this.varyPitch(780),
      endFilterFreq: this.varyPitch(1520),
      q: 1.4,
      pan,
    });
    this.playOscTone({
      freq: this.varyPitch(startTone, 0.05),
      endFreq: this.varyPitch(endTone, 0.05),
      durationSec: 0.075 * scale,
      type: 'sine',
      volume: 0.045,
      pan,
    });
  }

  public playJump(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();
    this.playOscTone({
      freq: this.varyPitch(290, 0.05),
      endFreq: this.varyPitch(660, 0.05),
      durationSec: 0.165 * scale,
      type: 'sine',
      volume: 0.12,
    });
    this.playOscTone({
      freq: this.varyPitch(435, 0.05),
      endFreq: this.varyPitch(880, 0.05),
      durationSec: 0.135 * scale,
      type: 'triangle',
      volume: 0.065,
      delaySec: 0.015 * scale,
    });
  }

  public playLand(surface: StepSurface = 'grass'): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();
    this.playOscTone({
      freq: this.varyPitch(205),
      endFreq: this.varyPitch(92),
      durationSec: 0.085 * scale,
      type: 'sine',
      volume: 0.115,
    });

    const surfaceFilter =
      surface === 'stone'
        ? 2000
        : surface === 'wood'
          ? 820
          : surface === 'tall_grass'
            ? 2200
            : surface === 'beach'
              ? 1650
              : 1300;
    const noiseColor: NoiseColor =
      surface === 'wood' ? 'brown' : surface === 'stone' ? 'white' : 'pink';

    this.playNoiseBurst({
      color: noiseColor,
      durationSec: 0.068 * scale,
      volume: 0.055,
      filterType: 'bandpass',
      filterFreq: this.varyPitch(surfaceFilter),
      q: 1.1,
    });
  }

  public playHide(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();
    this.playNoiseBurst({
      color: 'pink',
      durationSec: 0.1 * scale,
      volume: 0.075,
      filterType: 'bandpass',
      filterFreq: this.varyPitch(1850),
      endFilterFreq: this.varyPitch(2800),
      q: 1.5,
    });
    this.playNoiseBurst({
      color: 'pink',
      durationSec: 0.11 * scale,
      volume: 0.065,
      filterType: 'bandpass',
      filterFreq: this.varyPitch(2550),
      endFilterFreq: this.varyPitch(1450),
      q: 1.6,
      delaySec: 0.055 * scale,
    });
    this.playOscTone({
      freq: 350,
      endFreq: 245,
      durationSec: 0.09 * scale,
      type: 'sine',
      volume: 0.05,
    });
  }

  public playWait(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();
    // Tick-tock suave de woodblock / reloginho
    this.playOscTone({
      freq: this.varyPitch(790, 0.03),
      endFreq: 740,
      durationSec: 0.036 * scale,
      type: 'triangle',
      volume: 0.07,
    });
    this.playOscTone({
      freq: this.varyPitch(630, 0.03),
      endFreq: 590,
      durationSec: 0.036 * scale,
      type: 'sine',
      volume: 0.055,
      delaySec: 0.095 * scale,
    });
  }

  public playPushPull(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const scale = this.getSpeedTimeScale();
    this.playNoiseBurst({
      color: 'brown',
      durationSec: 0.22 * scale,
      volume: 0.14,
      filterType: 'bandpass',
      filterFreq: this.varyPitch(320),
      endFilterFreq: this.varyPitch(240),
      q: 1.3,
      attackSec: 0.035 * scale,
    });
    this.playOscTone({
      freq: this.varyPitch(118, 0.05),
      endFreq: 86,
      durationSec: 0.19 * scale,
      type: 'triangle',
      volume: 0.085,
      attackSec: 0.025 * scale,
    });
  }

  public playGateOpen(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    // Clack mecânico inicial
    this.playNoiseBurst({
      color: 'white',
      durationSec: 0.035,
      volume: 0.06,
      filterType: 'bandpass',
      filterFreq: 1800,
      q: 1.8,
    });
    this.playOscTone({
      freq: 460,
      endFreq: 310,
      durationSec: 0.045,
      type: 'triangle',
      volume: 0.085,
    });

    // Chime ascendente recompensador
    const notes = [N.G5, N.B5, N.D6];
    notes.forEach((freq, idx) => {
      this.playOscTone({
        freq,
        durationSec: 0.18,
        type: 'triangle',
        volume: 0.095,
        delaySec: 0.045 + idx * 0.06,
      });
      this.playOscTone({
        freq: freq * 2,
        durationSec: 0.12,
        type: 'sine',
        volume: 0.035,
        delaySec: 0.045 + idx * 0.06,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Falhas, Obstáculos & Acidentes Cômicos
  // ---------------------------------------------------------------------------

  public playSplash(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    // Ruído bandpass descendente (água real)
    this.playNoiseBurst({
      color: 'pink',
      durationSec: 0.28,
      volume: 0.15,
      filterType: 'bandpass',
      filterFreq: 1950,
      endFilterFreq: 420,
      q: 1.15,
      attackSec: 0.015,
    });
    this.playOscTone({
      freq: 260,
      endFreq: 105,
      durationSec: 0.14,
      type: 'sine',
      volume: 0.08,
    });

    // 3 bolhas ascendentes alegres
    const bubbles: Array<{ start: number; end: number; delay: number }> = [
      { start: 360, end: 640, delay: 0.055 },
      { start: 470, end: 820, delay: 0.125 },
      { start: 610, end: 1060, delay: 0.195 },
    ];
    for (const b of bubbles) {
      this.playOscTone({
        freq: this.varyPitch(b.start, 0.04),
        endFreq: this.varyPitch(b.end, 0.04),
        durationSec: 0.06,
        type: 'sine',
        volume: 0.075,
        delaySec: b.delay,
      });
    }
  }

  public playVoidFall(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    // Slide cômico de desenho ("woooop!")
    this.playOscTone({
      freq: 820,
      endFreq: 160,
      durationSec: 0.42,
      type: 'sine',
      volume: 0.115,
      attackSec: 0.02,
    });
    this.playOscTone({
      freq: 826,
      endFreq: 168,
      durationSec: 0.38,
      type: 'triangle',
      volume: 0.045,
      delaySec: 0.02,
    });
    this.playNoiseBurst({
      color: 'pink',
      durationSec: 0.1,
      volume: 0.055,
      filterType: 'lowpass',
      filterFreq: 520,
      delaySec: 0.36,
    });
  }

  public playBump(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    // "Bonk" cômico com leve mola — nunca irritante
    this.playOscTone({
      freq: this.varyPitch(215, 0.05),
      endFreq: 112,
      durationSec: 0.095,
      type: 'triangle',
      volume: 0.12,
    });
    this.playOscTone({
      freq: 160,
      endFreq: 245,
      durationSec: 0.065,
      type: 'sine',
      volume: 0.075,
      delaySec: 0.045,
    });
    this.playOscTone({
      freq: 245,
      endFreq: 185,
      durationSec: 0.07,
      type: 'sine',
      volume: 0.055,
      delaySec: 0.105,
    });
  }

  public playSoftFail(): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    // Cadência gentil de xilofone ("opa, quase lá!")
    const notes = [
      { freq: N.E5, delay: 0 },
      { freq: N.C5, delay: 0.115 },
    ];
    for (const note of notes) {
      this.playOscTone({
        freq: note.freq,
        durationSec: 0.17,
        type: 'sine',
        volume: 0.095,
        delaySec: note.delay,
      });
      this.playOscTone({
        freq: note.freq * 2,
        durationSec: 0.09,
        type: 'triangle',
        volume: 0.032,
        delaySec: note.delay,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Vozes dos Personagens: Miado (Formantes), Ronronado e Cão Guarda
  // ---------------------------------------------------------------------------

  public playMeow(mood: MeowMood = 'call'): void {
    const ready = this.prepareSfx();
    if (!ready) return;
    const { ctx, out } = ready;

    this.bus.duckMusic(0.42);

    const now = ctx.currentTime;
    const contours: Record<
      MeowMood,
      { f0: [number, number, number]; dur: number; f1: [number, number, number]; f2: [number, number, number] }
    > = {
      call: {
        f0: [510, 790, 560],
        dur: 0.3,
        f1: [680, 980, 520],
        f2: [2150, 1750, 1150],
      },
      happy: {
        f0: [590, 930, 770],
        dur: 0.24,
        f1: [760, 1080, 660],
        f2: [2300, 1950, 1450],
      },
      oops: {
        f0: [670, 560, 420],
        dur: 0.23,
        f1: [820, 640, 480],
        f2: [1950, 1500, 1050],
      },
      curious: {
        f0: [480, 620, 810],
        dur: 0.22,
        f1: [620, 820, 1040],
        f2: [1500, 1850, 2250],
      },
    };

    const profile = contours[mood];
    const [p0, p1, p2] = profile.f0.map((f) => this.varyPitch(f, 0.04)) as [number, number, number];
    const dur = profile.dur;
    const mid = now + dur * 0.44;
    const end = now + dur;

    // Fonte vocal rica filtrada por 2 filtros formantes bandpass (F1 + F2)
    const src = ctx.createOscillator();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(p0, now);
    src.frequency.exponentialRampToValueAtTime(Math.max(80, p1), mid);
    src.frequency.exponentialRampToValueAtTime(Math.max(80, p2), end);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.032);
    env.gain.setValueAtTime(0.095, mid);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    if (typeof ctx.createBiquadFilter === 'function') {
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.setValueAtTime(4.2, now);
      f1.frequency.setValueAtTime(profile.f1[0], now);
      f1.frequency.exponentialRampToValueAtTime(profile.f1[1], mid);
      f1.frequency.exponentialRampToValueAtTime(profile.f1[2], end);

      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.setValueAtTime(5.2, now);
      f2.frequency.setValueAtTime(profile.f2[0], now);
      f2.frequency.exponentialRampToValueAtTime(profile.f2[1], mid);
      f2.frequency.exponentialRampToValueAtTime(profile.f2[2], end);

      const f1Gain = ctx.createGain();
      f1Gain.gain.setValueAtTime(0.85, now);
      const f2Gain = ctx.createGain();
      f2Gain.gain.setValueAtTime(0.55, now);

      src.connect(f1);
      src.connect(f2);
      f1.connect(f1Gain);
      f2.connect(f2Gain);
      f1Gain.connect(env);
      f2Gain.connect(env);
    } else {
      src.connect(env);
    }

    env.connect(out);
    src.start(now);
    src.stop(end + 0.025);

    // Reforço suave da fundamental para calor felino
    const warmth = ctx.createOscillator();
    const warmthGain = ctx.createGain();
    warmth.type = 'sine';
    warmth.frequency.setValueAtTime(p0, now);
    warmth.frequency.exponentialRampToValueAtTime(Math.max(80, p1), mid);
    warmth.frequency.exponentialRampToValueAtTime(Math.max(80, p2), end);

    warmthGain.gain.setValueAtTime(0.0001, now);
    warmthGain.gain.linearRampToValueAtTime(0.045, now + 0.03);
    warmthGain.gain.exponentialRampToValueAtTime(0.0001, end);

    warmth.connect(warmthGain);
    warmthGain.connect(out);
    warmth.start(now);
    warmth.stop(end + 0.025);
  }

  public playPurr(delaySec = 0): void {
    const ready = this.prepareSfx();
    if (!ready) return;
    const { ctx, out } = ready;

    const start = ctx.currentTime + Math.max(0, delaySec);
    const dur = 0.72;
    const end = start + dur;

    const carrier = ctx.createOscillator();
    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(54, start);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(27, start);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(0.055, start + 0.14);
    amp.gain.setValueAtTime(0.05, end - 0.18);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    // Modulação rítmica ~24 Hz típica do ronronado felino
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, start);
    lfoGain.gain.setValueAtTime(0.024, start);
    lfo.connect(lfoGain);
    lfoGain.connect(amp.gain);

    carrier.connect(amp);
    sub.connect(amp);
    amp.connect(out);

    carrier.start(start);
    sub.start(start);
    lfo.start(start);
    carrier.stop(end + 0.02);
    sub.stop(end + 0.02);
    lfo.stop(end + 0.02);
  }

  public playAlert(kind: AlertKind = 'bark'): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    this.bus.duckMusic(0.38);

    if (kind === 'distracted') {
      // "Arf?" curioso subindo o tom
      this.scheduleBarkBurst(275, 430, 0.115, 0, 860, 0.09);
      return;
    }

    // Latido cômico de desenho: "Au! Au!"
    this.scheduleBarkBurst(335, 190, 0.105, 0, 740, 0.115);
    this.scheduleBarkBurst(375, 180, 0.125, 0.15, 780, 0.12);
  }

  // ---------------------------------------------------------------------------
  // Vitória, Estrelas, Blocos & UI
  // ---------------------------------------------------------------------------

  public playVictory(stars: 2 | 3 = 3, isHardcore = false): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    this.bus.duckMusic(isHardcore ? 1.85 : stars === 3 ? 1.35 : 1.05);

    if (isHardcore) {
      // Fanfarra épica Hardcore Python
      const melody = [N.G4, N.C5, N.E5, N.G5, N.B5, N.C6, N.D6, N.E6];
      melody.forEach((freq, idx) => {
        const delay = idx * 0.085;
        this.playOscTone({
          freq,
          durationSec: idx === melody.length - 1 ? 0.55 : 0.19,
          type: 'triangle',
          volume: 0.115,
          delaySec: delay,
        });
        this.playOscTone({
          freq: freq * 2,
          durationSec: idx === melody.length - 1 ? 0.45 : 0.12,
          type: 'sine',
          volume: 0.04,
          delaySec: delay,
        });
      });

      // Baixo triunfante + acorde brilhante final
      this.playOscTone({ freq: N.C4, durationSec: 0.75, type: 'sine', volume: 0.09, delaySec: 0.085 });
      const finalChord = [N.C6, N.E6, N.G6];
      for (const freq of finalChord) {
        this.playOscTone({
          freq,
          durationSec: 0.65,
          type: 'sine',
          volume: 0.06,
          delaySec: 0.62,
        });
      }
      this.playPurr(0.55);
      return;
    }

    if (stars === 2) {
      // Fanfarra alegre 2★
      const notes = [N.C5, N.E5, N.G5, N.C6];
      notes.forEach((freq, idx) => {
        this.playOscTone({
          freq,
          durationSec: idx === notes.length - 1 ? 0.36 : 0.16,
          type: 'triangle',
          volume: 0.11,
          delaySec: idx * 0.09,
        });
      });
      this.playOscTone({
        freq: N.E5,
        durationSec: 0.34,
        type: 'sine',
        volume: 0.055,
        delaySec: 0.27,
      });
      return;
    }

    // Fanfarra radiante 3★ + ronronado feliz
    const notes = [N.C5, N.E5, N.G5, N.B5, N.C6];
    notes.forEach((freq, idx) => {
      const delay = idx * 0.085;
      this.playOscTone({
        freq,
        durationSec: idx === notes.length - 1 ? 0.46 : 0.18,
        type: 'triangle',
        volume: 0.115,
        delaySec: delay,
      });
      this.playOscTone({
        freq: freq * 2,
        durationSec: 0.14,
        type: 'sine',
        volume: 0.036,
        delaySec: delay,
      });
    });

    // Acorde cintilante final
    [N.C6, N.E6, N.G6].forEach((freq) => {
      this.playOscTone({
        freq,
        durationSec: 0.48,
        type: 'sine',
        volume: 0.05,
        delaySec: 0.36,
      });
    });
    this.playPurr(0.42);
  }

  public playStarReveal(starIndex: 1 | 2 | 3): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const baseFreq = starIndex === 1 ? N.G5 : starIndex === 2 ? N.B5 : N.E6;

    this.playOscTone({
      freq: baseFreq,
      durationSec: starIndex === 3 ? 0.34 : 0.22,
      type: 'sine',
      volume: 0.11,
    });
    this.playOscTone({
      freq: baseFreq * 2,
      durationSec: starIndex === 3 ? 0.28 : 0.15,
      type: 'triangle',
      volume: 0.045,
      delaySec: 0.025,
    });

    if (starIndex === 3) {
      // Brilho extra na 3ª estrela!
      this.playOscTone({
        freq: N.C6,
        durationSec: 0.32,
        type: 'sine',
        volume: 0.055,
        delaySec: 0.04,
      });
      this.playOscTone({
        freq: N.G6,
        durationSec: 0.36,
        type: 'sine',
        volume: 0.05,
        delaySec: 0.06,
      });
    }
  }

  public playSnap(): void {
    this.playBlockEvent('snap', 0);
  }

  public playBlockEvent(kind: BlockEventKind = 'snap', depth = 0): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    const safeDepth = Math.max(0, Math.min(6, Math.floor(depth)));
    const depthOffset = safeDepth * 28;

    switch (kind) {
      case 'unsnap': {
        this.playOscTone({
          freq: 510 + depthOffset,
          endFreq: 335 + depthOffset * 0.5,
          durationSec: 0.05,
          type: 'sine',
          volume: 0.075,
        });
        break;
      }

      case 'delete': {
        this.playNoiseBurst({
          color: 'pink',
          durationSec: 0.1,
          volume: 0.065,
          filterType: 'bandpass',
          filterFreq: 1400,
          endFilterFreq: 480,
          q: 1.2,
        });
        this.playOscTone({
          freq: 380,
          endFreq: 200,
          durationSec: 0.095,
          type: 'triangle',
          volume: 0.07,
        });
        break;
      }

      case 'edit': {
        this.playOscTone({
          freq: this.varyPitch(660 + depthOffset, 0.03),
          endFreq: 730 + depthOffset,
          durationSec: 0.035,
          type: 'sine',
          volume: 0.065,
        });
        break;
      }

      case 'snap':
      default: {
        // Encaixe tátil estilo Scratch/Duolingo
        this.playOscTone({
          freq: 430 + depthOffset,
          endFreq: 615 + depthOffset,
          durationSec: 0.052,
          type: 'sine',
          volume: 0.09,
        });
        this.playNoiseBurst({
          color: 'white',
          durationSec: 0.016,
          volume: 0.035,
          filterType: 'bandpass',
          filterFreq: 2500 + depthOffset * 4,
          q: 1.6,
        });
        break;
      }
    }
  }

  public playUiClick(kind: UiClickKind = 'default'): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    switch (kind) {
      case 'run': {
        this.playOscTone({ freq: N.C5, durationSec: 0.055, type: 'triangle', volume: 0.085 });
        this.playOscTone({
          freq: N.G5,
          durationSec: 0.085,
          type: 'triangle',
          volume: 0.095,
          delaySec: 0.048,
        });
        break;
      }

      case 'reset': {
        this.playOscTone({ freq: N.E5, durationSec: 0.048, type: 'sine', volume: 0.075 });
        this.playOscTone({
          freq: N.C5,
          durationSec: 0.065,
          type: 'sine',
          volume: 0.075,
          delaySec: 0.042,
        });
        break;
      }

      case 'hint': {
        this.playOscTone({ freq: N.A5, durationSec: 0.09, type: 'sine', volume: 0.075 });
        this.playOscTone({
          freq: N.E6,
          durationSec: 0.14,
          type: 'sine',
          volume: 0.065,
          delaySec: 0.06,
        });
        break;
      }

      case 'camera': {
        this.playNoiseBurst({
          color: 'white',
          durationSec: 0.02,
          volume: 0.045,
          filterType: 'bandpass',
          filterFreq: 2600,
          q: 2.0,
        });
        this.playOscTone({ freq: 520, endFreq: 420, durationSec: 0.03, type: 'triangle', volume: 0.06 });
        break;
      }

      case 'hardcore': {
        [N.G4, N.D5, N.G5].forEach((freq, idx) => {
          this.playOscTone({
            freq,
            durationSec: 0.065,
            type: 'triangle',
            volume: 0.08,
            delaySec: idx * 0.038,
          });
        });
        break;
      }

      case 'tab': {
        this.playOscTone({ freq: 540, endFreq: 645, durationSec: 0.028, type: 'sine', volume: 0.06 });
        break;
      }

      case 'default':
      default: {
        this.playOscTone({ freq: 620, endFreq: 715, durationSec: 0.03, type: 'sine', volume: 0.065 });
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Música de Fundo Aconchegante por Bioma (Sequenciador Lookahead 120ms)
  // ---------------------------------------------------------------------------

  private handleUnlocked(): void {
    if (this.disposed) return;
    if (this.musicEnabled && !this.bus.isHidden()) {
      this.applyExecutionMusicMix();
      this.startMusicLoop();
      this.ambience.start();
    }
  }

  private applyExecutionMusicMix(): void {
    const isRunning = this.executionStatus === 'RUNNING';
    this.bus.setMusicMixLevel(isRunning ? 0.66 : 0.48, 0.32);
    this.bus.setMusicFilterCutoff(isRunning ? 4800 : 1900, 0.35);
  }

  private readonly activeMusicSources = new Set<{ stop: () => void; disconnect: () => void }>();

  private trackMusicSource(src: { stop: () => void; disconnect: () => void }): void {
    this.activeMusicSources.add(src);
    if (this.activeMusicSources.size > 48) {
      const oldest = this.activeMusicSources.values().next().value;
      if (oldest) this.activeMusicSources.delete(oldest);
    }
  }

  private startMusicLoop(): void {
    if (this.disposed || !this.musicEnabled || this.musicTimerId !== null) return;
    const ctx = this.bus.getContext();
    if (!ctx) return;

    this.nextMusicStepTime = ctx.currentTime + 0.08;
    this.scheduleMusicAhead();
    this.musicTimerId = setInterval(() => {
      this.scheduleMusicAhead();
    }, MUSIC_LOOKAHEAD_MS);
  }

  private stopMusicLoop(): void {
    if (this.musicTimerId !== null) {
      clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    for (const src of this.activeMusicSources) {
      try {
        src.stop();
      } catch {
        // Ignora caso já encerrado
      }
      try {
        src.disconnect();
      } catch {
        // Ignora
      }
    }
    this.activeMusicSources.clear();
  }

  private getMusicStepDurationSec(bpm: number): number {
    // 1 passo = 1 colcheia (meia batida)
    const speedBoost =
      this.executionStatus === 'RUNNING' && this.executionSpeed === 'fast'
        ? 1.16
        : this.executionStatus === 'RUNNING' && this.executionSpeed === 'slow'
          ? 0.94
          : 1.0;
    const effectiveBpm = bpm * speedBoost;
    return 60 / effectiveBpm / 2;
  }

  private scheduleMusicAhead(): void {
    if (this.disposed || !this.musicEnabled || this.bus.isHidden()) {
      this.stopMusicLoop();
      return;
    }

    const ctx = this.bus.getContext();
    const out = this.bus.getMusicOutput();
    if (!ctx || !out) return;

    const score = BIOME_SCORES[this.theme];
    const stepSec = this.getMusicStepDurationSec(score.bpm);

    // Protege contra acúmulo caso o event loop tenha ficado pausado
    if (this.nextMusicStepTime < ctx.currentTime - 0.15) {
      this.nextMusicStepTime = ctx.currentTime + 0.05;
    }

    while (this.nextMusicStepTime < ctx.currentTime + MUSIC_SCHEDULE_AHEAD_SEC) {
      this.scheduleMusicStep(ctx, out, score, this.musicStepIndex, this.nextMusicStepTime, stepSec);
      this.nextMusicStepTime += stepSec;
      this.musicStepIndex = (this.musicStepIndex + 1) % score.melody.length;
    }
  }

  private scheduleMusicStep(
    ctx: AudioContext,
    out: AudioNode,
    score: BiomeScore,
    stepIdx: number,
    when: number,
    stepSec: number,
  ): void {
    const isRunning = this.executionStatus === 'RUNNING';
    const melodyHz = score.melody[stepIdx] ?? 0;
    const bassHz = score.bass[stepIdx] ?? 0;
    const sparkleHz = score.sparkle[stepIdx] ?? 0;

    if (melodyHz > 0) {
      this.playMusicVoice(ctx, out, score.melodyVoice, melodyHz, when, stepSec * 1.45, 0.068);
    }

    if (bassHz > 0) {
      const bassDur = score.bassVoice === 'pizzicato' ? stepSec * 0.72 : stepSec * 1.85;
      const bassVol = isRunning ? 0.055 : 0.042;
      this.playMusicBass(ctx, out, score.bassVoice, bassHz, when, bassDur, bassVol);
    }

    if (sparkleHz > 0) {
      this.playMusicVoice(ctx, out, 'celesta', sparkleHz, when, stepSec * 1.9, 0.034);
    }

    // Pulso rítmico sutil ativado durante RUNNING
    if (isRunning && stepIdx % 2 === 1) {
      this.scheduleMusicPulse(ctx, out, when, stepIdx % 4 === 3 ? 0.018 : 0.011);
    }
  }

  private playMusicVoice(
    ctx: AudioContext,
    out: AudioNode,
    voice: BiomeScore['melodyVoice'],
    freq: number,
    when: number,
    durationSec: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (voice === 'marimba') {
      osc.type = 'triangle';
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(volume, when + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(durationSec, 0.32));
    } else if (voice === 'kalimba') {
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(volume * 1.05, when + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(durationSec, 0.42));
    } else if (voice === 'island') {
      osc.type = 'triangle';
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(volume * 0.95, when + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(durationSec, 0.36));
    } else {
      // celesta: sino doce e cristalino
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(volume * 0.9, when + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(durationSec, 0.5));

      const overtone = ctx.createOscillator();
      const overtoneGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, when);
      overtoneGain.gain.setValueAtTime(0.0001, when);
      overtoneGain.gain.linearRampToValueAtTime(volume * 0.28, when + 0.008);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(durationSec * 0.65, 0.28));
      overtone.connect(overtoneGain);
      overtoneGain.connect(out);
      overtone.start(when);
      overtone.stop(when + Math.min(durationSec * 0.65, 0.28) + 0.02);
      this.trackMusicSource(overtone);
    }

    osc.frequency.setValueAtTime(freq, when);
    osc.connect(gain);
    gain.connect(out);
    osc.start(when);
    osc.stop(when + durationSec + 0.03);
    this.trackMusicSource(osc);
  }

  private playMusicBass(
    ctx: AudioContext,
    out: AudioNode,
    voice: BiomeScore['bassVoice'],
    freq: number,
    when: number,
    durationSec: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = voice === 'pizzicato' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + (voice === 'pizzicato' ? 0.008 : 0.025));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    osc.connect(gain);
    gain.connect(out);
    osc.start(when);
    osc.stop(when + durationSec + 0.03);
    this.trackMusicSource(osc);
  }

  private scheduleMusicPulse(ctx: AudioContext, out: AudioNode, when: number, volume: number): void {
    const buffer = this.noiseBank.getBuffer(ctx, 'pink');
    if (!buffer || typeof ctx.createBufferSource !== 'function') return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.042);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2800, when);
      src.connect(filter);
      filter.connect(gain);
    } else {
      src.connect(gain);
    }

    gain.connect(out);
    src.start(when, Math.random() * 1.4, 0.05);
  }

  // ---------------------------------------------------------------------------
  // Primitivas Internas de Síntese
  // ---------------------------------------------------------------------------

  private prepareSfx(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.disposed || !this.sfxEnabled) return null;
    const ctx = this.bus.getContext();
    const out = this.bus.getSfxOutput();
    if (!ctx || !out) return null;
    return { ctx, out };
  }

  private getSpeedTimeScale(): number {
    if (this.executionSpeed === 'fast') return 0.78;
    if (this.executionSpeed === 'slow') return 1.14;
    return 1.0;
  }

  private varyPitch(baseFreq: number, maxRatio = PITCH_VARIATION_RATIO): number {
    const delta = (Math.random() * 2 - 1) * maxRatio;
    return Math.max(40, baseFreq * (1 + delta));
  }

  private scheduleCollectNote(visual: CollectVisual, freq: number, delaySec: number): void {
    const ready = this.prepareSfx();
    if (!ready) return;

    switch (visual) {
      case 'yarn': {
        // Kalimba quente e aconchegante
        this.playOscTone({
          freq,
          durationSec: 0.22,
          type: 'sine',
          volume: 0.125,
          delaySec,
        });
        this.playOscTone({
          freq: freq * 0.5,
          durationSec: 0.16,
          type: 'triangle',
          volume: 0.05,
          delaySec,
        });
        this.playOscTone({
          freq: freq * 1.5,
          durationSec: 0.11,
          type: 'sine',
          volume: 0.038,
          delaySec: delaySec + 0.015,
        });
        break;
      }

      case 'star': {
        // Sininho cristalino cintilante
        this.playOscTone({
          freq,
          durationSec: 0.26,
          type: 'sine',
          volume: 0.11,
          delaySec,
        });
        this.playOscTone({
          freq: freq * 2,
          durationSec: 0.22,
          type: 'sine',
          volume: 0.055,
          delaySec: delaySec + 0.02,
        });
        this.playOscTone({
          freq: freq * 3,
          durationSec: 0.16,
          type: 'triangle',
          volume: 0.028,
          delaySec: delaySec + 0.045,
        });
        break;
      }

      case 'drop': {
        // Acorde satisfatório de 5ª justa ao entregar item na cesta/camina
        this.playOscTone({
          freq,
          durationSec: 0.24,
          type: 'triangle',
          volume: 0.105,
          delaySec,
        });
        this.playOscTone({
          freq: freq * 1.5,
          durationSec: 0.26,
          type: 'sine',
          volume: 0.1,
          delaySec: delaySec + 0.035,
        });
        this.playOscTone({
          freq: freq * 2,
          durationSec: 0.22,
          type: 'sine',
          volume: 0.05,
          delaySec: delaySec + 0.07,
        });
        break;
      }

      case 'fish':
      default: {
        // Marimba saltitante + gotinha d'água ascendente
        this.playOscTone({
          freq,
          durationSec: 0.18,
          type: 'triangle',
          volume: 0.115,
          delaySec,
        });
        this.playOscTone({
          freq: freq * 1.15,
          endFreq: freq * 2.0,
          durationSec: 0.07,
          type: 'sine',
          volume: 0.07,
          delaySec: delaySec + 0.045,
        });
        break;
      }
    }
  }

  private scheduleBarkBurst(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    delaySec: number,
    formantHz: number,
    volume: number,
  ): void {
    const ready = this.prepareSfx();
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime + delaySec;
    const end = now + durationSec;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(this.varyPitch(startFreq, 0.04), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(70, endFreq), end);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    if (typeof ctx.createBiquadFilter === 'function') {
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(formantHz, now);
      formant.Q.setValueAtTime(2.4, now);
      osc.connect(formant);
      formant.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(out);
    osc.start(now);
    osc.stop(end + 0.02);

    this.playNoiseBurst({
      color: 'pink',
      durationSec: durationSec * 0.65,
      volume: volume * 0.35,
      filterType: 'bandpass',
      filterFreq: formantHz * 1.25,
      q: 1.5,
      delaySec,
    });
  }

  private playOscTone(params: {
    freq: number;
    durationSec: number;
    type: OscillatorType;
    volume: number;
    endFreq?: number;
    delaySec?: number;
    attackSec?: number;
    pan?: number;
  }): void {
    const ready = this.prepareSfx();
    if (!ready) return;
    const { ctx, out } = ready;

    const delay = Math.max(0, params.delaySec ?? 0);
    const dur = Math.max(0.015, params.durationSec);
    const attack = Math.min(dur * 0.45, Math.max(0.005, params.attackSec ?? 0.01));
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = params.type;
    osc.frequency.setValueAtTime(Math.max(40, params.freq), now);
    if (params.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, params.endFreq), now + dur);
    }

    const sfxVolume = Math.min(0.48, Math.max(0.0002, params.volume * 1.85));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(sfxVolume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);

    if (params.pan !== undefined) {
      const panner = this.bus.createPanner(params.pan);
      if (panner) {
        gain.connect(panner);
        panner.connect(out);
      } else {
        gain.connect(out);
      }
    } else {
      gain.connect(out);
    }

    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playNoiseBurst(params: {
    color: NoiseColor;
    durationSec: number;
    volume: number;
    filterType: BiquadFilterType;
    filterFreq: number;
    endFilterFreq?: number;
    q?: number;
    delaySec?: number;
    attackSec?: number;
    pan?: number;
  }): void {
    const ready = this.prepareSfx();
    if (!ready) return;
    const { ctx, out } = ready;

    if (typeof ctx.createBufferSource !== 'function') return;
    const buffer = this.noiseBank.getBuffer(ctx, params.color);
    if (!buffer) return;

    const delay = Math.max(0, params.delaySec ?? 0);
    const dur = Math.max(0.015, params.durationSec);
    const attack = Math.min(dur * 0.45, Math.max(0.004, params.attackSec ?? 0.008));
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const sfxVolume = Math.min(0.48, Math.max(0.0002, params.volume * 1.9));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(sfxVolume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = params.filterType;
      filter.frequency.setValueAtTime(Math.max(60, params.filterFreq), now);
      if (params.endFilterFreq !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(60, params.endFilterFreq),
          now + dur,
        );
      }
      filter.Q.setValueAtTime(params.q ?? 1.0, now);
      src.connect(filter);
      filter.connect(gain);
    } else {
      src.connect(gain);
    }

    if (params.pan !== undefined) {
      const panner = this.bus.createPanner(params.pan);
      if (panner) {
        gain.connect(panner);
        panner.connect(out);
      } else {
        gain.connect(out);
      }
    } else {
      gain.connect(out);
    }

    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(now, offset, dur + 0.02);
  }
}
