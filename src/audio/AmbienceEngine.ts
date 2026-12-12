import type { LevelTheme } from '../types';
import type { AudioBus } from './AudioBus';
import { NoiseBank, type NoiseColor } from './NoiseBank';

export interface AmbienceEngineOptions {
  initialTheme?: LevelTheme;
  crossfadeSec?: number;
  noiseBank?: NoiseBank;
}

interface StoppableAudioNode {
  stop: (when?: number) => void;
  disconnect: () => void;
}

interface AmbienceBedLayer {
  theme: LevelTheme;
  layerGain: GainNode;
  sources: StoppableAudioNode[];
  nodes: AudioNode[];
  cleanupTimerId: ReturnType<typeof setTimeout> | null;
}

interface ModulatedNoiseSpec {
  color: NoiseColor;
  filterType: BiquadFilterType;
  filterFreqHz: number;
  filterQ: number;
  filterLfoHz: number;
  filterLfoDepthHz: number;
  baseGain: number;
  gainLfoDepth: number;
  startOffsetSec?: number;
}

const DEFAULT_CROSSFADE_SEC = 1.2;
const INITIAL_FADE_IN_SEC = 0.85;
const BEACH_WAVE_CYCLE_SEC = 8.5;

const PARK_BIRD_NOTES_HZ = [1567.98, 1760.0, 1975.53, 2349.32, 2637.02] as const;

/**
 * Motor procedural de Paisagem Sonora (0 KB externos, Web Audio API) por bioma.
 * - Conecta no barramento `ambienceGain` do `AudioBus` (obedecendo automaticamente ao toggle de Música e ao ducking).
 * - Crossfade suave (~1.2s) ao alternar entre `meadow`, `park`, `beach` e `night`.
 * - Degrada 100% silenciosamente em ambientes sem AudioContext (Node/Vitest/SSR) e limpa todos os timers e nós.
 */
export class AmbienceEngine {
  private readonly bus: AudioBus;
  private readonly noiseBank: NoiseBank;
  private readonly ownsNoiseBank: boolean;
  private readonly crossfadeSec: number;

  private theme: LevelTheme;
  private running = false;
  private disposed = false;

  private activeBed: AmbienceBedLayer | null = null;
  private readonly fadingBeds = new Set<AmbienceBedLayer>();
  private accentTimerId: ReturnType<typeof setTimeout> | null = null;
  private cricketPanSide: -1 | 1 = -1;

  constructor(bus: AudioBus, options: AmbienceEngineOptions = {}) {
    this.bus = bus;
    this.theme = options.initialTheme ?? 'meadow';
    this.crossfadeSec = Math.max(0.1, options.crossfadeSec ?? DEFAULT_CROSSFADE_SEC);

    if (options.noiseBank) {
      this.noiseBank = options.noiseBank;
      this.ownsNoiseBank = false;
    } else {
      this.noiseBank = new NoiseBank(4);
      this.ownsNoiseBank = true;
    }
  }

  public getTheme(): LevelTheme {
    return this.theme;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public setTheme(theme: LevelTheme): void {
    if (this.disposed) return;
    if (this.theme === theme) return;

    this.theme = theme;

    if (!this.running) return;

    this.clearAccentTimer();
    if (this.crossfadeToTheme(theme)) {
      this.scheduleNextAccent(true);
    }
  }

  public start(): void {
    if (this.disposed) return;

    const alreadyActive = this.running && this.activeBed !== null;
    this.running = true;
    if (alreadyActive) return;

    const ctx = this.bus.getContext();
    const out = this.bus.getAmbienceOutput();
    if (!ctx || !out) return;

    const bed = this.createBedForTheme(ctx, out, this.theme, INITIAL_FADE_IN_SEC);
    if (bed) {
      this.activeBed = bed;
    }

    this.clearAccentTimer();
    this.scheduleNextAccent(true);
  }

  public stop(): void {
    this.running = false;
    this.clearAccentTimer();

    if (this.activeBed) {
      this.teardownBed(this.activeBed);
      this.activeBed = null;
    }

    for (const bed of this.fadingBeds) {
      this.teardownBed(bed);
    }
    this.fadingBeds.clear();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    if (this.ownsNoiseBank) {
      this.noiseBank.clear();
    }
  }

  // ---------------------------------------------------------------------------
  // Crossfade & Construção de Camadas Contínuas por Bioma
  // ---------------------------------------------------------------------------

  private crossfadeToTheme(nextTheme: LevelTheme): boolean {
    const ctx = this.bus.getContext();
    const out = this.bus.getAmbienceOutput();
    if (!ctx || !out) return false;

    const now = ctx.currentTime;
    const prevBed = this.activeBed;
    this.activeBed = null;

    if (prevBed) {
      this.fadeOutAndRetireBed(prevBed, now, this.crossfadeSec);
    }

    const nextBed = this.createBedForTheme(ctx, out, nextTheme, this.crossfadeSec);
    if (nextBed) {
      this.activeBed = nextBed;
    }
    return true;
  }

  private fadeOutAndRetireBed(
    bed: AmbienceBedLayer,
    now: number,
    fadeSec: number,
  ): void {
    this.fadingBeds.add(bed);

    const gainParam = bed.layerGain.gain;
    gainParam.cancelScheduledValues(now);
    gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
    gainParam.linearRampToValueAtTime(0.0001, now + fadeSec);

    bed.cleanupTimerId = setTimeout(() => {
      bed.cleanupTimerId = null;
      this.fadingBeds.delete(bed);
      this.teardownBed(bed);
    }, Math.ceil((fadeSec + 0.15) * 1000));
  }

  private createBedForTheme(
    ctx: AudioContext,
    ambienceOut: AudioNode,
    theme: LevelTheme,
    fadeInSec: number,
  ): AmbienceBedLayer | null {
    if (typeof ctx.createGain !== 'function') return null;

    const now = ctx.currentTime;
    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(0.0001, now);
    layerGain.gain.linearRampToValueAtTime(1, now + fadeInSec);
    layerGain.connect(ambienceOut);

    const bed: AmbienceBedLayer = {
      theme,
      layerGain,
      sources: [],
      nodes: [layerGain],
      cleanupTimerId: null,
    };

    const specs = this.getBedNoiseSpecs(theme);
    for (const spec of specs) {
      this.attachModulatedNoiseLayer(ctx, bed, spec);
    }

    return bed;
  }

  private getBedNoiseSpecs(theme: LevelTheme): ModulatedNoiseSpec[] {
    switch (theme) {
      case 'meadow':
        // Brisa suave: pink noise lowpass ~750Hz modulado por LFO 0.12Hz
        return [
          {
            color: 'pink',
            filterType: 'lowpass',
            filterFreqHz: 750,
            filterQ: 0.8,
            filterLfoHz: 0.12,
            filterLfoDepthHz: 220,
            baseGain: 0.14,
            gainLfoDepth: 0.035,
            startOffsetSec: 0,
          },
        ];

      case 'park':
        // Brisa dourada suave + farfalhar contínuo de folhas nas copas
        return [
          {
            color: 'pink',
            filterType: 'lowpass',
            filterFreqHz: 620,
            filterQ: 0.75,
            filterLfoHz: 0.1,
            filterLfoDepthHz: 170,
            baseGain: 0.12,
            gainLfoDepth: 0.03,
            startOffsetSec: 0,
          },
          {
            color: 'pink',
            filterType: 'bandpass',
            filterFreqHz: 2200,
            filterQ: 1.6,
            filterLfoHz: 0.17,
            filterLfoDepthHz: 520,
            baseGain: 0.055,
            gainLfoDepth: 0.025,
            startOffsetSec: 1.3,
          },
        ];

      case 'beach': {
        // Marulhar contínuo de ondas: ciclo lento ~8.5s (surf profundo + espuma na areia)
        const waveHz = 1 / BEACH_WAVE_CYCLE_SEC;
        return [
          {
            color: 'brown',
            filterType: 'lowpass',
            filterFreqHz: 340,
            filterQ: 0.7,
            filterLfoHz: waveHz,
            filterLfoDepthHz: 180,
            baseGain: 0.19,
            gainLfoDepth: 0.095,
            startOffsetSec: 0,
          },
          {
            color: 'pink',
            filterType: 'lowpass',
            filterFreqHz: 1120,
            filterQ: 0.9,
            filterLfoHz: waveHz * 1.07,
            filterLfoDepthHz: 480,
            baseGain: 0.075,
            gainLfoDepth: 0.05,
            startOffsetSec: 1.7,
          },
        ];
      }

      case 'night':
        // Brisa noturna aveludada (grave macio + ar sutil)
        return [
          {
            color: 'brown',
            filterType: 'lowpass',
            filterFreqHz: 360,
            filterQ: 0.65,
            filterLfoHz: 0.08,
            filterLfoDepthHz: 110,
            baseGain: 0.11,
            gainLfoDepth: 0.025,
            startOffsetSec: 0,
          },
          {
            color: 'pink',
            filterType: 'lowpass',
            filterFreqHz: 520,
            filterQ: 0.7,
            filterLfoHz: 0.06,
            filterLfoDepthHz: 90,
            baseGain: 0.035,
            gainLfoDepth: 0.01,
            startOffsetSec: 0.9,
          },
        ];
    }
  }

  private attachModulatedNoiseLayer(
    ctx: AudioContext,
    bed: AmbienceBedLayer,
    spec: ModulatedNoiseSpec,
  ): void {
    if (typeof ctx.createBufferSource !== 'function') return;

    const buffer = this.noiseBank.getBuffer(ctx, spec.color);
    if (!buffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(spec.baseGain, now);

    let filter: BiquadFilterNode | null = null;
    if (typeof ctx.createBiquadFilter === 'function') {
      filter = ctx.createBiquadFilter();
      filter.type = spec.filterType;
      filter.frequency.setValueAtTime(spec.filterFreqHz, now);
      filter.Q.setValueAtTime(spec.filterQ, now);
      src.connect(filter);
      filter.connect(modGain);
      bed.nodes.push(filter);
    } else {
      src.connect(modGain);
    }

    modGain.connect(bed.layerGain);
    bed.nodes.push(modGain);

    // LFO lento para respiração orgânica (filtro + amplitude)
    if (typeof ctx.createOscillator === 'function') {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(spec.filterLfoHz, now);

      if (filter && spec.filterLfoDepthHz > 0) {
        const filterLfoGain = ctx.createGain();
        filterLfoGain.gain.setValueAtTime(spec.filterLfoDepthHz, now);
        lfo.connect(filterLfoGain);
        filterLfoGain.connect(filter.frequency);
        bed.nodes.push(filterLfoGain);
      }

      if (spec.gainLfoDepth > 0) {
        const ampLfoGain = ctx.createGain();
        ampLfoGain.gain.setValueAtTime(spec.gainLfoDepth, now);
        lfo.connect(ampLfoGain);
        ampLfoGain.connect(modGain.gain);
        bed.nodes.push(ampLfoGain);
      }

      lfo.start(now);
      bed.sources.push(lfo);
    }

    const offset =
      spec.startOffsetSec !== undefined && buffer.duration > 0
        ? spec.startOffsetSec % buffer.duration
        : 0;
    try {
      src.start(now, offset);
    } catch {
      src.start(now);
    }
    bed.sources.push(src);
  }

  private teardownBed(bed: AmbienceBedLayer): void {
    if (bed.cleanupTimerId !== null) {
      clearTimeout(bed.cleanupTimerId);
      bed.cleanupTimerId = null;
    }

    for (const src of bed.sources) {
      try {
        src.stop();
      } catch {
        // Ignora caso já tenha sido parado
      }
      try {
        src.disconnect();
      } catch {
        // Ignora erros de desconexão
      }
    }

    for (const node of bed.nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignora erros de desconexão
      }
    }

    bed.sources.length = 0;
    bed.nodes.length = 0;
  }

  // ---------------------------------------------------------------------------
  // Acentos Procedurais Ocasionais (Pássaros FM, Folhas, Espuma, Grilos)
  // ---------------------------------------------------------------------------

  private clearAccentTimer(): void {
    if (this.accentTimerId !== null) {
      clearTimeout(this.accentTimerId);
      this.accentTimerId = null;
    }
  }

  private getAccentIntervalMs(theme: LevelTheme, initial: boolean): number {
    switch (theme) {
      case 'meadow':
        // Passarinhos FM a cada 4–8s
        return initial ? this.randomRange(1600, 3200) : this.randomRange(4000, 8000);
      case 'park':
        // Canto melodioso + farfalhar a cada 4–7.5s
        return initial ? this.randomRange(1700, 3200) : this.randomRange(4000, 7500);
      case 'beach':
        // Quebra de espuma suave ocasional a cada 6–10.5s
        return initial ? this.randomRange(2400, 4200) : this.randomRange(6000, 10500);
      case 'night':
        // Grilos alternando L/R a cada 2.5–5s
        return initial ? this.randomRange(1100, 2200) : this.randomRange(2500, 5000);
    }
  }

  private scheduleNextAccent(initial = false): void {
    if (this.disposed || !this.running) return;

    this.clearAccentTimer();
    const delayMs = this.getAccentIntervalMs(this.theme, initial);

    this.accentTimerId = setTimeout(() => {
      this.accentTimerId = null;
      if (this.disposed || !this.running || this.bus.isHidden()) return;

      this.triggerThemeAccent(this.theme);
      this.scheduleNextAccent(false);
    }, delayMs);
  }

  private triggerThemeAccent(theme: LevelTheme): void {
    const ctx = this.bus.getContext();
    const out = this.activeBed?.layerGain ?? this.bus.getAmbienceOutput();
    if (!ctx || !out) return;

    switch (theme) {
      case 'meadow':
        this.playMeadowBirdChirps(ctx, out);
        break;
      case 'park':
        if (Math.random() < 0.72) {
          this.playParkMelodiousBird(ctx, out);
        } else {
          this.playLeafRustleGust(ctx, out);
        }
        break;
      case 'beach':
        this.playBeachFoamWash(ctx, out);
        break;
      case 'night':
        this.playNightCrickets(ctx, out);
        break;
    }
  }

  /**
   * Meadow: 2–3 chirps musicais de passarinho com síntese FM e pan estéreo aleatório.
   */
  private playMeadowBirdChirps(ctx: AudioContext, out: AudioNode): void {
    if (typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') return;

    const chirpCount = Math.random() < 0.55 ? 3 : 2;
    const pan = this.randomRange(-0.75, 0.75);
    const dest = this.connectOptionalPanner(out, pan);
    const basePitch = this.randomRange(2350, 3150);

    let offset = 0;
    for (let i = 0; i < chirpCount; i += 1) {
      const start = ctx.currentTime + offset;
      const dur = this.randomRange(0.085, 0.13);
      const startFreq = basePitch * this.randomRange(0.92, 1.06);
      const peakFreq = startFreq * this.randomRange(1.18, 1.36);
      const endFreq = startFreq * this.randomRange(0.96, 1.12);

      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(startFreq, start);
      carrier.frequency.exponentialRampToValueAtTime(peakFreq, start + dur * 0.48);
      carrier.frequency.exponentialRampToValueAtTime(endFreq, start + dur);

      // Modulador FM para brilho/trinado orgânico de passarinho
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(this.randomRange(34, 58), start);
      modGain.gain.setValueAtTime(this.randomRange(140, 280), start);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.085, start + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      carrier.connect(env);
      env.connect(dest);

      carrier.start(start);
      mod.start(start);
      carrier.stop(start + dur + 0.025);
      mod.stop(start + dur + 0.025);

      offset += dur + this.randomRange(0.08, 0.15);
    }
  }

  /**
   * Park: frase melodiosa curta de 3–4 notas com suave vibrato FM e pan estéreo.
   */
  private playParkMelodiousBird(ctx: AudioContext, out: AudioNode): void {
    if (typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') return;

    const noteCount = Math.random() < 0.5 ? 4 : 3;
    const pan = this.randomRange(-0.7, 0.7);
    const dest = this.connectOptionalPanner(out, pan);
    let offset = 0;

    for (let i = 0; i < noteCount; i += 1) {
      const idx = Math.floor(Math.random() * PARK_BIRD_NOTES_HZ.length);
      const baseFreq = PARK_BIRD_NOTES_HZ[idx]!;
      const start = ctx.currentTime + offset;
      const dur = i === noteCount - 1 ? this.randomRange(0.16, 0.24) : this.randomRange(0.09, 0.13);

      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(baseFreq * 0.94, start);
      carrier.frequency.exponentialRampToValueAtTime(baseFreq, start + 0.025);
      carrier.frequency.exponentialRampToValueAtTime(baseFreq * 1.03, start + dur);

      const vibrato = ctx.createOscillator();
      const vibratoGain = ctx.createGain();
      vibrato.type = 'sine';
      vibrato.frequency.setValueAtTime(this.randomRange(22, 34), start);
      vibratoGain.gain.setValueAtTime(this.randomRange(35, 70), start);
      vibrato.connect(vibratoGain);
      vibratoGain.connect(carrier.frequency);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.075, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      carrier.connect(env);
      env.connect(dest);

      carrier.start(start);
      vibrato.start(start);
      carrier.stop(start + dur + 0.025);
      vibrato.stop(start + dur + 0.025);

      offset += dur + this.randomRange(0.055, 0.11);
    }
  }

  /**
   * Park: rajada suave de farfalhar de folhas ao vento.
   */
  private playLeafRustleGust(ctx: AudioContext, out: AudioNode): void {
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createGain !== 'function') return;
    const buffer = this.noiseBank.getBuffer(ctx, 'pink');
    if (!buffer) return;

    const now = ctx.currentTime;
    const dur = this.randomRange(0.95, 1.45);
    const pan = this.randomRange(-0.65, 0.65);
    const dest = this.connectOptionalPanner(out, pan);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.07, now + dur * 0.42);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.8, now);
      filter.frequency.setValueAtTime(1650, now);
      filter.frequency.exponentialRampToValueAtTime(2850, now + dur * 0.45);
      filter.frequency.exponentialRampToValueAtTime(1450, now + dur);
      src.connect(filter);
      filter.connect(env);
    } else {
      src.connect(env);
    }

    env.connect(dest);
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    try {
      src.start(now, offset, dur + 0.03);
    } catch {
      src.start(now);
    }
  }

  /**
   * Beach: leve espuma estéreo espraiando na areia.
   */
  private playBeachFoamWash(ctx: AudioContext, out: AudioNode): void {
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createGain !== 'function') return;
    const buffer = this.noiseBank.getBuffer(ctx, 'pink');
    if (!buffer) return;

    const now = ctx.currentTime;
    const dur = this.randomRange(1.6, 2.3);
    const pan = this.randomRange(-0.55, 0.55);
    const dest = this.connectOptionalPanner(out, pan);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.065, now + dur * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(0.95, now);
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(1750, now + dur * 0.35);
      filter.frequency.exponentialRampToValueAtTime(680, now + dur);
      src.connect(filter);
      filter.connect(env);
    } else {
      src.connect(env);
    }

    env.connect(dest);
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    try {
      src.start(now, offset, dur + 0.03);
    } catch {
      src.start(now);
    }
  }

  /**
   * Night: grilos procedurais suaves (~4.2kHz com tremolo 26–28Hz em rajadas curtas alternando L/R).
   */
  private playNightCrickets(ctx: AudioContext, out: AudioNode): void {
    if (typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') return;

    // Alterna lado estéreo L/R a cada rajada de grilos
    const pan = this.cricketPanSide * this.randomRange(0.38, 0.76);
    this.cricketPanSide = this.cricketPanSide === -1 ? 1 : -1;

    const dest = this.connectOptionalPanner(out, pan);
    const carrierFreq = this.randomRange(4120, 4300);
    const tremoloHz = this.randomRange(26, 28);
    const burstCount = Math.random() < 0.5 ? 3 : 2;

    let offset = 0;
    for (let i = 0; i < burstCount; i += 1) {
      const start = ctx.currentTime + offset;
      const dur = this.randomRange(0.15, 0.22);

      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(carrierFreq, start);

      // Tremolo 26–28Hz modulando amplitude da rajada
      const tremoloGain = ctx.createGain();
      tremoloGain.gain.setValueAtTime(0.55, start);

      const tremoloLfo = ctx.createOscillator();
      const tremoloDepth = ctx.createGain();
      tremoloLfo.type = 'sine';
      tremoloLfo.frequency.setValueAtTime(tremoloHz, start);
      tremoloDepth.gain.setValueAtTime(0.42, start);
      tremoloLfo.connect(tremoloDepth);
      tremoloDepth.connect(tremoloGain.gain);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.055, start + 0.02);
      env.gain.setValueAtTime(0.052, start + dur - 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(carrierFreq, start);
        filter.Q.setValueAtTime(3.2, start);
        carrier.connect(filter);
        filter.connect(tremoloGain);
      } else {
        carrier.connect(tremoloGain);
      }

      tremoloGain.connect(env);
      env.connect(dest);

      carrier.start(start);
      tremoloLfo.start(start);
      carrier.stop(start + dur + 0.025);
      tremoloLfo.stop(start + dur + 0.025);

      offset += dur + this.randomRange(0.09, 0.14);
    }
  }

  private connectOptionalPanner(out: AudioNode, pan: number): AudioNode {
    const panner = this.bus.createPanner(pan);
    if (panner) {
      panner.connect(out);
      return panner;
    }
    return out;
  }

  private randomRange(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }
}
