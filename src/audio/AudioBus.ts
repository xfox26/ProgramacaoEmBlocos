export interface AudioBusOptions {
  sfxEnabled?: boolean;
  musicEnabled?: boolean;
}

type AudioContextConstructor = new () => AudioContext;

const MASTER_GAIN_DEFAULT = 0.95;
const SFX_GAIN_DEFAULT = 1.1;
const MUSIC_GAIN_DEFAULT = 0.44;
const AMBIENCE_GAIN_DEFAULT = 0.22;
const DUCK_LINEAR_GAIN = 0.5012; // ~ -6 dB

/**
 * Gerenciador central de barramentos Web Audio API:
 * - Instancia AudioContext sob demanda (lazy) com degradação 100% silenciosa em SSR/Vitest.
 * - Roteia sfxGain e musicGain (com ambienceGain acoplado em musicGain) por masterGain -> DynamicsCompressorNode.
 * - Desbloqueia automaticamente no 1º gesto do usuário (pointerdown / keydown).
 * - Faz fade suave quando a aba perde foco (document.visibilitychange) e suporta ducking (-6 dB).
 */
export class AudioBus {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicMixGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private ambienceGain: GainNode | null = null;

  private sfxEnabled: boolean;
  private musicEnabled: boolean;
  private musicMixLevel = 0.5;
  private musicFilterCutoffHz = 2100;
  private ambienceLevel = AMBIENCE_GAIN_DEFAULT;
  private unlocked = false;
  private hidden = false;
  private disposed = false;
  private duckUntilTime = 0;

  private autoUnlockBound = false;
  private visibilityBound = false;
  private readonly unlockCallbacks = new Set<() => void>();
  private readonly visibilityCallbacks = new Set<(hidden: boolean) => void>();

  private readonly handleGestureUnlock = (): void => {
    if (this.disposed) return;
    this.unlock();
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.disposed || typeof document === 'undefined') return;
    const isHidden = Boolean(document.hidden);
    if (this.hidden === isHidden) return;
    this.hidden = isHidden;

    const ctx = this.ctx;
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      if (isHidden) {
        this.rampParam(this.masterGain.gain, 0.0001, now, 0.08);
      } else {
        if (ctx.state === 'suspended' && (this.sfxEnabled || this.musicEnabled)) {
          void ctx.resume().catch(() => undefined);
        }
        this.rampParam(this.masterGain.gain, MASTER_GAIN_DEFAULT, now, 0.14);
      }
    }

    for (const cb of this.visibilityCallbacks) {
      cb(isHidden);
    }
  };

  constructor(options: AudioBusOptions = {}) {
    this.sfxEnabled = options.sfxEnabled ?? true;
    this.musicEnabled = options.musicEnabled ?? true;

    if (typeof document !== 'undefined') {
      this.hidden = Boolean(document.hidden);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = true;
    }
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isHidden(): boolean {
    return this.hidden;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public setSfxEnabled(enabled: boolean, fadeSec = 0.015): void {
    this.sfxEnabled = enabled;
    if (!this.ctx || !this.sfxGain) return;
    this.rampParam(
      this.sfxGain.gain,
      enabled ? SFX_GAIN_DEFAULT : 0,
      this.ctx.currentTime,
      fadeSec,
    );
  }

  public setMusicEnabled(enabled: boolean, fadeSec = 0.025): void {
    this.musicEnabled = enabled;
    if (!this.ctx || !this.musicGain) return;
    this.rampParam(
      this.musicGain.gain,
      enabled ? MUSIC_GAIN_DEFAULT : 0,
      this.ctx.currentTime,
      fadeSec,
    );
  }

  public setMusicMixLevel(level: number, fadeSec = 0.3): void {
    const clamped = Math.max(0, Math.min(1.2, level));
    this.musicMixLevel = clamped;
    if (!this.ctx || !this.musicMixGain) return;
    this.rampParam(this.musicMixGain.gain, clamped, this.ctx.currentTime, fadeSec);
  }

  public setMusicFilterCutoff(hz: number, fadeSec = 0.3): void {
    const clamped = Math.max(300, Math.min(16000, hz));
    this.musicFilterCutoffHz = clamped;
    if (!this.ctx || !this.musicFilter) return;
    this.rampParam(this.musicFilter.frequency, clamped, this.ctx.currentTime, fadeSec);
  }

  public setAmbienceLevel(level: number, fadeSec = 0.25): void {
    const clamped = Math.max(0, Math.min(1, level));
    this.ambienceLevel = clamped;
    if (!this.ctx || !this.ambienceGain) return;
    this.rampParam(this.ambienceGain.gain, clamped, this.ctx.currentTime, fadeSec);
  }

  /**
   * Registra desbloqueio automático no primeiro gesto do usuário (pointerdown / keydown).
   */
  public bindAutoUnlock(onUnlock?: () => void): void {
    if (this.disposed) return;

    if (onUnlock) {
      if (this.unlocked) {
        onUnlock();
      } else {
        this.unlockCallbacks.add(onUnlock);
      }
    }

    if (this.autoUnlockBound || this.unlocked || typeof window === 'undefined') {
      return;
    }

    if (typeof window.addEventListener !== 'function') {
      return;
    }

    window.addEventListener('pointerdown', this.handleGestureUnlock, {
      passive: true,
      capture: true,
    });
    window.addEventListener('keydown', this.handleGestureUnlock, {
      passive: true,
      capture: true,
    });
    this.autoUnlockBound = true;
  }

  public onVisibilityChange(callback: (hidden: boolean) => void): () => void {
    this.visibilityCallbacks.add(callback);
    return () => {
      this.visibilityCallbacks.delete(callback);
    };
  }

  /**
   * Tenta criar/retomar o AudioContext imediatamente (ideal durante gesto do usuário).
   */
  public unlock(): boolean {
    if (this.disposed) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.unbindAutoUnlockListeners();
      for (const cb of this.unlockCallbacks) {
        cb();
      }
      this.unlockCallbacks.clear();
    }

    return true;
  }

  /**
   * Retorna o AudioContext pronto para agendamento (ou null em SSR / Vitest / disposed).
   */
  public getContext(): AudioContext | null {
    if (this.disposed) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;

    if (!this.hidden && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  }

  public getSfxOutput(): AudioNode | null {
    if (!this.ensureContext()) return null;
    return this.sfxGain;
  }

  public getMusicOutput(): AudioNode | null {
    if (!this.ensureContext()) return null;
    return this.musicFilter ?? this.musicMixGain ?? this.musicGain;
  }

  public getAmbienceOutput(): AudioNode | null {
    if (!this.ensureContext()) return null;
    return this.ambienceGain;
  }

  public getCompressor(): DynamicsCompressorNode | null {
    if (!this.ensureContext()) return null;
    return this.compressor;
  }

  /**
   * Cria um StereoPannerNode com segurança (retorna null se o ambiente não suportar).
   */
  public createPanner(pan: number): StereoPannerNode | null {
    const ctx = this.getContext();
    if (!ctx || typeof ctx.createStereoPanner !== 'function') return null;
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
    return panner;
  }

  /**
   * Atenua suavemente a música/ambiente em -6 dB durante fanfarras, miados ou alertas.
   */
  public duckMusic(durationSec = 0.5): void {
    if (this.disposed || !this.musicEnabled) return;
    const ctx = this.ctx;
    const duckGain = this.musicDuckGain;
    if (!ctx || !duckGain) return;

    const now = ctx.currentTime;
    const safeDuration = Math.max(0.1, durationSec);
    const attackSec = 0.035;
    const releaseSec = 0.24;
    const holdUntil = Math.max(this.duckUntilTime, now + safeDuration);
    this.duckUntilTime = holdUntil;

    duckGain.gain.cancelScheduledValues(now);
    duckGain.gain.setValueAtTime(duckGain.gain.value, now);
    duckGain.gain.linearRampToValueAtTime(DUCK_LINEAR_GAIN, now + attackSec);
    duckGain.gain.setValueAtTime(DUCK_LINEAR_GAIN, holdUntil);
    duckGain.gain.linearRampToValueAtTime(1, holdUntil + releaseSec);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.unbindAutoUnlockListeners();
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = false;
    }

    this.unlockCallbacks.clear();
    this.visibilityCallbacks.clear();

    const ctx = this.ctx;
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicDuckGain = null;
    this.musicMixGain = null;
    this.musicFilter = null;
    this.ambienceGain = null;

    if (ctx && typeof ctx.close === 'function' && ctx.state !== 'closed') {
      void ctx.close().catch(() => undefined);
    }
  }

  private unbindAutoUnlockListeners(): void {
    if (!this.autoUnlockBound || typeof window === 'undefined') return;
    if (typeof window.removeEventListener === 'function') {
      window.removeEventListener('pointerdown', this.handleGestureUnlock, true);
      window.removeEventListener('keydown', this.handleGestureUnlock, true);
    }
    this.autoUnlockBound = false;
  }

  private resolveAudioContextCtor(): AudioContextConstructor | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: AudioContextConstructor;
      webkitAudioContext?: AudioContextConstructor;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;

    const AudioCtx = this.resolveAudioContextCtor();
    if (!AudioCtx) return null;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }

    const now = ctx.currentTime ?? 0;

    // Master + Compressor anti-clipping
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.hidden ? 0.0001 : MASTER_GAIN_DEFAULT, now);

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, now);
      compressor.knee.setValueAtTime(18, now);
      compressor.ratio.setValueAtTime(6, now);
      compressor.attack.setValueAtTime(0.005, now);
      compressor.release.setValueAtTime(0.14, now);

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      this.compressor = compressor;
    } else {
      masterGain.connect(ctx.destination);
    }

    // Barramento SFX
    const sfxGain = ctx.createGain();
    sfxGain.gain.setValueAtTime(this.sfxEnabled ? SFX_GAIN_DEFAULT : 0, now);
    sfxGain.connect(masterGain);

    // Barramento Música & Ambiente:
    // musicFilter -> musicMixGain -> musicDuckGain -> musicGain -> masterGain
    // ambienceGain -----------------> musicDuckGain -> musicGain -> masterGain
    const musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(this.musicEnabled ? MUSIC_GAIN_DEFAULT : 0, now);
    musicGain.connect(masterGain);

    const musicDuckGain = ctx.createGain();
    musicDuckGain.gain.setValueAtTime(1, now);
    musicDuckGain.connect(musicGain);

    const musicMixGain = ctx.createGain();
    musicMixGain.gain.setValueAtTime(this.musicMixLevel, now);
    musicMixGain.connect(musicDuckGain);

    let musicFilter: BiquadFilterNode | null = null;
    if (typeof ctx.createBiquadFilter === 'function') {
      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.setValueAtTime(this.musicFilterCutoffHz, now);
      musicFilter.Q.setValueAtTime(0.7, now);
      musicFilter.connect(musicMixGain);
    }

    const ambienceGain = ctx.createGain();
    ambienceGain.gain.setValueAtTime(this.ambienceLevel, now);
    ambienceGain.connect(musicDuckGain);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.sfxGain = sfxGain;
    this.musicGain = musicGain;
    this.musicDuckGain = musicDuckGain;
    this.musicMixGain = musicMixGain;
    this.musicFilter = musicFilter;
    this.ambienceGain = ambienceGain;

    if (ctx.state === 'running' && !this.unlocked) {
      this.unlocked = true;
      this.unbindAutoUnlockListeners();
      for (const cb of this.unlockCallbacks) {
        cb();
      }
      this.unlockCallbacks.clear();
    }

    return ctx;
  }

  private rampParam(param: AudioParam, target: number, now: number, durationSec: number): void {
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    if (durationSec <= 0.001) {
      param.setValueAtTime(target, now);
    } else {
      param.linearRampToValueAtTime(target, now + durationSec);
    }
  }
}
