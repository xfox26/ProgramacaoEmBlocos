import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LevelTheme } from '../types';
import {
  AmbienceEngine,
  AudioBus,
  COLLECT_PENTATONIC_HZ,
  NoiseBank,
  SoundManager,
  type AlertKind,
  type BlockEventKind,
  type CollectVisual,
  type MeowMood,
  type StepSurface,
  type UiClickKind,
} from './index';

// -----------------------------------------------------------------------------
// Mock leve de Web Audio API para validar roteamento, combos, pan e ducking
// -----------------------------------------------------------------------------

interface RecordedParamCall {
  method: 'setValueAtTime' | 'linearRampToValueAtTime' | 'exponentialRampToValueAtTime' | 'cancelScheduledValues';
  args: number[];
}

class MockAudioParam {
  public value: number;
  public calls: RecordedParamCall[] = [];

  constructor(initial = 0) {
    this.value = initial;
  }

  public setValueAtTime(val: number, time: number): this {
    this.value = val;
    this.calls.push({ method: 'setValueAtTime', args: [val, time] });
    return this;
  }

  public linearRampToValueAtTime(val: number, time: number): this {
    this.value = val;
    this.calls.push({ method: 'linearRampToValueAtTime', args: [val, time] });
    return this;
  }

  public exponentialRampToValueAtTime(val: number, time: number): this {
    this.value = val;
    this.calls.push({ method: 'exponentialRampToValueAtTime', args: [val, time] });
    return this;
  }

  public cancelScheduledValues(time: number): this {
    this.calls.push({ method: 'cancelScheduledValues', args: [time] });
    return this;
  }
}

class MockNode {
  public connections: unknown[] = [];

  public connect(dest: unknown): unknown {
    this.connections.push(dest);
    return dest;
  }

  public disconnect(): void {
    this.connections.length = 0;
  }
}

class MockGainNode extends MockNode {
  public gain = new MockAudioParam(1);
}

class MockCompressorNode extends MockNode {
  public threshold = new MockAudioParam(-24);
  public knee = new MockAudioParam(30);
  public ratio = new MockAudioParam(12);
  public attack = new MockAudioParam(0.003);
  public release = new MockAudioParam(0.25);
}

class MockBiquadFilterNode extends MockNode {
  public type: BiquadFilterType = 'lowpass';
  public frequency = new MockAudioParam(350);
  public Q = new MockAudioParam(1);
}

class MockStereoPannerNode extends MockNode {
  public pan = new MockAudioParam(0);
}

class MockOscillatorNode extends MockNode {
  public type: OscillatorType = 'sine';
  public frequency = new MockAudioParam(440);
  public startedAt: number | null = null;
  public stoppedAt: number | null = null;

  public start(when = 0): void {
    this.startedAt = when;
  }

  public stop(when = 0): void {
    this.stoppedAt = when;
  }
}

class MockBufferSourceNode extends MockNode {
  public buffer: AudioBuffer | null = null;
  public loop = false;
  public startedAt: number | null = null;
  public stopped = false;

  public start(when = 0): void {
    this.startedAt = when;
  }

  public stop(): void {
    this.stopped = true;
  }
}

class MockAudioBuffer {
  public readonly numberOfChannels: number;
  public readonly length: number;
  public readonly sampleRate: number;
  public readonly duration: number;
  private readonly channels: Float32Array[];

  constructor(channels: number, length: number, sampleRate: number) {
    this.numberOfChannels = channels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.channels = Array.from({ length: channels }, () => new Float32Array(length));
  }

  public getChannelData(index: number): Float32Array {
    return this.channels[index]!;
  }
}

class MockAudioContext {
  public state: AudioContextState = 'running';
  public currentTime = 1.0;
  public sampleRate = 44100;
  public destination = new MockNode();

  public gains: MockGainNode[] = [];
  public compressors: MockCompressorNode[] = [];
  public filters: MockBiquadFilterNode[] = [];
  public panners: MockStereoPannerNode[] = [];
  public oscillators: MockOscillatorNode[] = [];
  public bufferSources: MockBufferSourceNode[] = [];
  public buffersCreated = 0;
  public closed = false;
  public resumed = 0;

  public createGain(): GainNode {
    const node = new MockGainNode();
    this.gains.push(node);
    return node as unknown as GainNode;
  }

  public createDynamicsCompressor(): DynamicsCompressorNode {
    const node = new MockCompressorNode();
    this.compressors.push(node);
    return node as unknown as DynamicsCompressorNode;
  }

  public createBiquadFilter(): BiquadFilterNode {
    const node = new MockBiquadFilterNode();
    this.filters.push(node);
    return node as unknown as BiquadFilterNode;
  }

  public createStereoPanner(): StereoPannerNode {
    const node = new MockStereoPannerNode();
    this.panners.push(node);
    return node as unknown as StereoPannerNode;
  }

  public createOscillator(): OscillatorNode {
    const node = new MockOscillatorNode();
    this.oscillators.push(node);
    return node as unknown as OscillatorNode;
  }

  public createBufferSource(): AudioBufferSourceNode {
    const node = new MockBufferSourceNode();
    this.bufferSources.push(node);
    return node as unknown as AudioBufferSourceNode;
  }

  public createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
    this.buffersCreated += 1;
    return new MockAudioBuffer(channels, length, sampleRate) as unknown as AudioBuffer;
  }

  public resume(): Promise<void> {
    this.resumed += 1;
    this.state = 'running';
    return Promise.resolve();
  }

  public close(): Promise<void> {
    this.closed = true;
    this.state = 'closed';
    return Promise.resolve();
  }
}

function installMockWindow(initialState: AudioContextState = 'running') {
  let latestCtx: MockAudioContext | null = null;
  const listeners = new Map<string, Set<EventListener>>();

  class BoundMockAudioContext extends MockAudioContext {
    constructor() {
      super();
      this.state = initialState;
      latestCtx = this;
    }
  }

  const fakeWindow = {
    AudioContext: BoundMockAudioContext,
    addEventListener: (type: string, cb: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener: (type: string, cb: EventListener) => {
      listeners.get(type)?.delete(cb);
    },
  };

  vi.stubGlobal('window', fakeWindow);

  return {
    getCtx: () => latestCtx,
    dispatchGesture: (type: 'pointerdown' | 'keydown') => {
      for (const cb of [...(listeners.get(type) ?? [])]) {
        cb(new Event(type));
      }
    },
    listenerCount: (type: string) => listeners.get(type)?.size ?? 0,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// -----------------------------------------------------------------------------
// Testes unitários (Node / sem Web Audio API)
// -----------------------------------------------------------------------------

describe('SoundManager — estado padrão e controles independentes', () => {
  it('inicia por padrão com sfxEnabled=true, musicEnabled=true e isMuted()=false', () => {
    const sm = new SoundManager();
    expect(sm.isSfxEnabled()).toBe(true);
    expect(sm.isMusicEnabled()).toBe(true);
    expect(sm.isMuted()).toBe(false);
    sm.dispose();
  });

  it('mantém retrocompatibilidade com construtor booleano (initialMuted)', () => {
    const muted = new SoundManager(true);
    expect(muted.isSfxEnabled()).toBe(false);
    expect(muted.isMusicEnabled()).toBe(false);
    expect(muted.isMuted()).toBe(true);
    muted.dispose();

    const unmuted = new SoundManager(false);
    expect(unmuted.isSfxEnabled()).toBe(true);
    expect(unmuted.isMusicEnabled()).toBe(true);
    expect(unmuted.isMuted()).toBe(false);
    unmuted.dispose();
  });

  it('permite alternar SFX e Música de forma independente e setMuted(true) desliga ambos', () => {
    const sm = new SoundManager();

    sm.setMusicEnabled(false);
    expect(sm.isMusicEnabled()).toBe(false);
    expect(sm.isSfxEnabled()).toBe(true);
    expect(sm.isMuted()).toBe(false);

    sm.setMusicEnabled(true);
    sm.setSfxEnabled(false);
    expect(sm.isSfxEnabled()).toBe(false);
    expect(sm.isMusicEnabled()).toBe(true);
    expect(sm.isMuted()).toBe(false);

    sm.setMusicEnabled(false);
    expect(sm.isMuted()).toBe(true);

    sm.setMuted(false);
    expect(sm.isSfxEnabled()).toBe(true);
    expect(sm.isMusicEnabled()).toBe(true);
    expect(sm.isMuted()).toBe(false);

    sm.setMuted(true);
    expect(sm.isSfxEnabled()).toBe(false);
    expect(sm.isMusicEnabled()).toBe(false);
    expect(sm.isMuted()).toBe(true);

    sm.dispose();
  });

  it('rastreia tema, estado de execução e velocidade corretamente', () => {
    const sm = new SoundManager();
    expect(sm.getTheme()).toBe('meadow');
    expect(sm.getExecutionStatus()).toBe('IDLE');
    expect(sm.getExecutionSpeed()).toBe('normal');

    sm.setTheme('night');
    sm.setExecutionState('RUNNING', 'fast');
    expect(sm.getTheme()).toBe('night');
    expect(sm.getExecutionStatus()).toBe('RUNNING');
    expect(sm.getExecutionSpeed()).toBe('fast');

    sm.setExecutionSpeed('slow');
    expect(sm.getExecutionSpeed()).toBe('slow');
    sm.dispose();
  });
});

describe('SoundManager — combo pentatônico e degradação silenciosa em Node/Vitest', () => {
  it('sobe o combo na coleta, respeita teto da escala pentatônica e reseta com resetCombo()', () => {
    const sm = new SoundManager();
    expect(sm.getComboStep()).toBe(0);

    sm.playCollect('fish');
    sm.playCollect('yarn');
    sm.playCollect('star');
    expect(sm.getComboStep()).toBe(3);

    sm.playCollectBurst(10, 'star');
    expect(sm.getComboStep()).toBe(COLLECT_PENTATONIC_HZ.length - 1);

    sm.resetCombo();
    expect(sm.getComboStep()).toBe(0);

    sm.playCollectBurst(2, 'fish');
    expect(sm.getComboStep()).toBe(2);

    sm.dispose();
  });

  it('executa todos os métodos públicos sem lançar erros em ambiente sem AudioContext', () => {
    const sm = new SoundManager();
    const surfaces: StepSurface[] = ['grass', 'tall_grass', 'stone', 'wood', 'beach'];
    const visuals: CollectVisual[] = ['fish', 'yarn', 'star', 'drop'];
    const moods: MeowMood[] = ['call', 'happy', 'oops', 'curious'];
    const alerts: AlertKind[] = ['bark', 'distracted'];
    const blockKinds: BlockEventKind[] = ['snap', 'unsnap', 'delete', 'edit'];
    const uiKinds: UiClickKind[] = ['default', 'run', 'reset', 'hint', 'camera', 'hardcore', 'tab'];

    expect(() => {
      sm.setTheme('meadow');
      sm.setTheme('park');
      sm.setTheme('beach');
      sm.setTheme('night');
      sm.setExecutionSpeed('slow');
      sm.setExecutionSpeed('fast');
      sm.setExecutionState('RUNNING', 'fast');
      sm.setExecutionState('IDLE', 'normal');

      for (const s of surfaces) {
        sm.playStep(s);
        sm.playLand(s);
      }

      sm.playTurn('left');
      sm.playTurn('right');
      sm.playJump();
      sm.playHide();
      sm.playWait();
      sm.playPushPull();
      sm.playGateOpen();
      sm.playSplash();
      sm.playVoidFall();
      sm.playBump();
      sm.playSoftFail();

      for (const v of visuals) {
        sm.playCollect(v);
      }
      sm.playCollectBurst(3, 'star');
      sm.resetCombo();

      for (const m of moods) {
        sm.playMeow(m);
      }
      sm.playPurr();

      for (const a of alerts) {
        sm.playAlert(a);
      }

      sm.playVictory(2, false);
      sm.playVictory(3, false);
      sm.playVictory(3, true);
      sm.playStarReveal(1);
      sm.playStarReveal(2);
      sm.playStarReveal(3);

      sm.playSnap();
      for (const k of blockKinds) {
        sm.playBlockEvent(k, 2);
      }

      for (const u of uiKinds) {
        sm.playUiClick(u);
      }

      sm.dispose();
      // Chamadas pós-dispose também devem degradar silenciosamente
      sm.playStep();
      sm.playVictory();
    }).not.toThrow();
  });
});

// -----------------------------------------------------------------------------
// Testes com Web Audio API mockada (roteamento, NoiseBank, combos, música)
// -----------------------------------------------------------------------------

describe('NoiseBank & AudioBus — síntese e barramentos (mocked Web Audio)', () => {
  it('NoiseBank gera e reutiliza em cache buffers de 2s para white, pink e brown noise', () => {
    const mockCtx = new MockAudioContext() as unknown as AudioContext;
    const bank = new NoiseBank(2);

    const w1 = bank.getBuffer(mockCtx, 'white');
    const w2 = bank.getBuffer(mockCtx, 'white');
    const p1 = bank.getBuffer(mockCtx, 'pink');
    const b1 = bank.getBuffer(mockCtx, 'brown');

    expect(w1).toBeTruthy();
    expect(w1).toBe(w2);
    expect(p1).toBeTruthy();
    expect(b1).toBeTruthy();
    expect((mockCtx as unknown as MockAudioContext).buffersCreated).toBe(3);
    expect(w1!.length).toBe(44100 * 2);

    bank.clear();
  });

  it('AudioBus cria DynamicsCompressorNode, conecta ambienceGain em musicGain e desbloqueia no 1º gesto', () => {
    const env = installMockWindow('suspended');
    const bus = new AudioBus({ sfxEnabled: true, musicEnabled: true });

    let unlockedCount = 0;
    bus.bindAutoUnlock(() => {
      unlockedCount += 1;
    });

    expect(env.listenerCount('pointerdown')).toBe(1);
    expect(env.listenerCount('keydown')).toBe(1);
    expect(bus.isUnlocked()).toBe(false);

    env.dispatchGesture('pointerdown');

    expect(bus.isUnlocked()).toBe(true);
    expect(unlockedCount).toBe(1);
    expect(env.listenerCount('pointerdown')).toBe(0);
    expect(env.listenerCount('keydown')).toBe(0);

    const ctx = env.getCtx()!;
    expect(ctx.compressors.length).toBe(1);
    expect(ctx.resumed).toBeGreaterThanOrEqual(1);
    expect(bus.getSfxOutput()).toBeTruthy();
    expect(bus.getMusicOutput()).toBeTruthy();
    expect(bus.getAmbienceOutput()).toBeTruthy();

    bus.dispose();
    expect(ctx.closed).toBe(true);
  });

  it('SoundManager sobe notas na escala pentatônica, aplica pan no turn e formantes no meow', () => {
    const env = installMockWindow('running');
    const sm = new SoundManager({ sfxEnabled: true, musicEnabled: false });

    sm.playCollect('yarn'); // C5 = 523.25
    sm.playCollect('yarn'); // D5 = 587.33
    sm.playCollect('yarn'); // E5 = 659.25

    const ctx = env.getCtx()!;
    const freqs = ctx.oscillators.map((o) => o.frequency.calls[0]?.args[0]);
    expect(freqs).toContain(COLLECT_PENTATONIC_HZ[0]);
    expect(freqs).toContain(COLLECT_PENTATONIC_HZ[1]);
    expect(freqs).toContain(COLLECT_PENTATONIC_HZ[2]);

    // Burst de 3 itens deve agendar com 70ms entre notas
    const oscBeforeBurst = ctx.oscillators.length;
    sm.resetCombo();
    sm.playCollectBurst(3, 'fish');
    const burstOscs = ctx.oscillators.slice(oscBeforeBurst);
    const startTimes = [...new Set(burstOscs.map((o) => Number((o.startedAt ?? 0).toFixed(3))))].sort(
      (a, b) => a - b,
    );
    expect(startTimes.length).toBeGreaterThanOrEqual(3);

    // Pan estéreo -0.25 / +0.25 no playTurn
    sm.playTurn('left');
    sm.playTurn('right');
    const pans = ctx.panners.map((p) => p.pan.value);
    expect(pans).toContain(-0.25);
    expect(pans).toContain(0.25);

    // Miado usa 2 filtros formantes bandpass
    const filtersBeforeMeow = ctx.filters.length;
    sm.playMeow('happy');
    const meowFilters = ctx.filters
      .slice(filtersBeforeMeow)
      .filter((f) => f.type === 'bandpass');
    expect(meowFilters.length).toBe(2);

    // Desligar SFX impede criação de novos osciladores de SFX
    sm.setSfxEnabled(false);
    const oscCountMuted = ctx.oscillators.length;
    sm.playJump();
    sm.playVictory(3, true);
    expect(ctx.oscillators.length).toBe(oscCountMuted);

    sm.dispose();
  });

  it('Música de fundo inicia automaticamente no 1º gesto quando musicEnabled=true e para ao desligar', () => {
    vi.useFakeTimers();
    const env = installMockWindow('suspended');
    const sm = new SoundManager({ sfxEnabled: true, musicEnabled: true });

    // Antes do primeiro gesto não agenda notas musicais
    expect(env.getCtx()).toBeNull();

    // 1º gesto do usuário desbloqueia e inicia a música do bioma!
    env.dispatchGesture('pointerdown');
    const ctx = env.getCtx()!;
    expect(ctx).not.toBeNull();
    const notesAfterStart = ctx.oscillators.length;
    expect(notesAfterStart).toBeGreaterThan(0);

    // Avançar tempo agenda novas notas
    ctx.currentTime += 0.5;
    vi.advanceTimersByTime(240);
    expect(ctx.oscillators.length).toBeGreaterThan(notesAfterStart);

    // Desligar música interrompe loop imediatamente
    sm.setMusicEnabled(false);
    const notesAfterStop = ctx.oscillators.length;
    ctx.currentTime += 1.0;
    vi.advanceTimersByTime(600);
    expect(ctx.oscillators.length).toBe(notesAfterStop);

    sm.dispose();
  });

  it('visibilitychange pausa música e faz fade suave; duckMusic atenua -6 dB e recupera', () => {
    vi.useFakeTimers();
    const docListeners = new Map<string, Set<EventListener>>();
    const fakeDocument = {
      hidden: false,
      addEventListener: (type: string, cb: EventListener) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(cb);
      },
      removeEventListener: (type: string, cb: EventListener) => {
        docListeners.get(type)?.delete(cb);
      },
    };
    vi.stubGlobal('document', fakeDocument);

    const env = installMockWindow('suspended');
    const sm = new SoundManager({ sfxEnabled: true, musicEnabled: true });

    env.dispatchGesture('keydown');
    const ctx = env.getCtx()!;
    const bus = sm.getAudioBus();

    // duckMusic deve agendar atenuação ~ -6 dB (0.5012) e retorno a 1
    bus.duckMusic(0.5);
    const duckGain = ctx.gains[3]!; // [0]=master, [1]=sfx, [2]=music, [3]=musicDuck
    const rampTargets = duckGain.gain.calls
      .filter((c) => c.method === 'linearRampToValueAtTime')
      .map((c) => c.args[0]);
    expect(rampTargets.some((v) => v !== undefined && Math.abs(v - 0.5012) < 0.01)).toBe(true);
    expect(rampTargets).toContain(1);

    // Ocultar aba deve pausar loop musical e atenuar masterGain
    fakeDocument.hidden = true;
    for (const cb of [...(docListeners.get('visibilitychange') ?? [])]) {
      cb(new Event('visibilitychange'));
    }
    expect(bus.isHidden()).toBe(true);
    const oscWhenHidden = ctx.oscillators.length;
    ctx.currentTime += 1.0;
    vi.advanceTimersByTime(500);
    expect(ctx.oscillators.length).toBe(oscWhenHidden);

    // Voltar à aba retoma música suavemente
    fakeDocument.hidden = false;
    for (const cb of [...(docListeners.get('visibilitychange') ?? [])]) {
      cb(new Event('visibilitychange'));
    }
    expect(bus.isHidden()).toBe(false);
    ctx.currentTime += 0.5;
    vi.advanceTimersByTime(240);
    expect(ctx.oscillators.length).toBeGreaterThan(oscWhenHidden);

    sm.dispose();
    expect(docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
  });
});

// -----------------------------------------------------------------------------
// Testes da Paisagem Sonora Procedural (AmbienceEngine) e Integração
// -----------------------------------------------------------------------------

describe('AmbienceEngine — paisagem sonora por bioma, crossfade e limpeza', () => {
  it('degrada 100% silenciosamente sem AudioContext (Node/Vitest) e não vaza timers', () => {
    vi.useFakeTimers();
    const bus = new AudioBus({ sfxEnabled: true, musicEnabled: true });
    const ambience = new AmbienceEngine(bus);
    const themes: LevelTheme[] = ['meadow', 'park', 'beach', 'night'];

    expect(() => {
      ambience.start();
      expect(ambience.isRunning()).toBe(true);

      for (const theme of themes) {
        ambience.setTheme(theme);
        expect(ambience.getTheme()).toBe(theme);
      }

      expect(vi.getTimerCount()).toBe(0);

      ambience.stop();
      expect(ambience.isRunning()).toBe(false);

      ambience.dispose();
      expect(ambience.isDisposed()).toBe(true);

      // Chamadas pós-dispose devem ser no-ops seguros
      ambience.start();
      ambience.setTheme('meadow');
      expect(ambience.isRunning()).toBe(false);
    }).not.toThrow();

    bus.dispose();
  });

  it('conecta no ambienceGain e cria paisagens sonoras distintas para meadow, park, beach e night com crossfade ~1.2s', () => {
    vi.useFakeTimers();
    const env = installMockWindow('running');
    const bus = new AudioBus({ sfxEnabled: true, musicEnabled: true });
    const ambience = new AmbienceEngine(bus, { initialTheme: 'meadow' });

    // 1) MEADOW: brisa lowpass ~750Hz modulada por LFO 0.12Hz + passarinhos FM com pan estéreo
    ambience.start();
    const ctx = env.getCtx()!;
    const ambienceOut = bus.getAmbienceOutput() as unknown as MockGainNode;

    const meadowLayerGain = ctx.gains.find((g) => g.connections.includes(ambienceOut));
    expect(meadowLayerGain).toBeDefined();
    expect(ctx.bufferSources.some((s) => s.loop)).toBe(true);
    expect(ctx.filters.some((f) => f.type === 'lowpass' && f.frequency.value === 750)).toBe(true);
    expect(
      ctx.oscillators.some((o) => Math.abs((o.frequency.calls[0]?.args[0] ?? 0) - 0.12) < 0.001),
    ).toBe(true);

    const oscBeforeBirds = ctx.oscillators.length;
    const panBeforeBirds = ctx.panners.length;
    vi.advanceTimersByTime(4500);
    expect(ctx.oscillators.length).toBeGreaterThan(oscBeforeBirds);
    expect(ctx.panners.length).toBeGreaterThan(panBeforeBirds);

    // 2) PARK: crossfade suave ~1.2s, farfalhar de folhas bandpass ~2200Hz e limpeza do bed anterior
    const meadowSources = [...ctx.bufferSources];
    const filtersBeforePark = ctx.filters.length;
    const switchTime = ctx.currentTime;
    ambience.setTheme('park');

    // Layer anterior agenda rampa linear de fade-out de 1.2s até 0.0001
    const fadeOutCall = meadowLayerGain!.gain.calls.find(
      (c) => c.method === 'linearRampToValueAtTime' && c.args[0] === 0.0001,
    );
    expect(fadeOutCall).toBeDefined();
    expect(fadeOutCall!.args[1]).toBeCloseTo(switchTime + 1.2, 2);

    // Novo bed de park possui bandpass de folhas ~2200Hz
    const parkFilters = ctx.filters.slice(filtersBeforePark);
    expect(parkFilters.some((f) => f.type === 'bandpass' && f.frequency.value === 2200)).toBe(true);

    // Após concluir crossfade (~1.35s), fontes do bed anterior são encerradas
    vi.advanceTimersByTime(1400);
    expect(meadowSources.every((s) => s.stopped)).toBe(true);

    // 3) BEACH: marulhar contínuo em ciclo lento ~8.5s (1 / 8.5 ≈ 0.1176 Hz)
    const oscBeforeBeach = ctx.oscillators.length;
    ambience.setTheme('beach');
    const beachOscs = ctx.oscillators.slice(oscBeforeBeach);
    const waveLfoHz = 1 / 8.5;
    expect(
      beachOscs.some((o) => Math.abs((o.frequency.calls[0]?.args[0] ?? 0) - waveLfoHz) < 0.002),
    ).toBe(true);

    // 4) NIGHT: grilos procedurais (~4.2kHz com tremolo 26-28Hz) alternando pan L/R
    ambience.setTheme('night');
    const oscBeforeCrickets = ctx.oscillators.length;
    const pannersBeforeCrickets = ctx.panners.length;
    vi.advanceTimersByTime(9000);

    const nightOscs = ctx.oscillators.slice(oscBeforeCrickets);
    const hasCricketCarrier = nightOscs.some((o) => {
      const f = o.frequency.calls[0]?.args[0] ?? 0;
      return f >= 4050 && f <= 4350;
    });
    const hasCricketTremolo = nightOscs.some((o) => {
      const f = o.frequency.calls[0]?.args[0] ?? 0;
      return f >= 26 && f <= 28;
    });
    expect(hasCricketCarrier).toBe(true);
    expect(hasCricketTremolo).toBe(true);

    const cricketPans = ctx.panners.slice(pannersBeforeCrickets).map((p) => p.pan.value);
    expect(cricketPans.some((p) => p < 0)).toBe(true);
    expect(cricketPans.some((p) => p > 0)).toBe(true);

    // stop() encerra todos os nós e limpa todos os timers
    ambience.stop();
    expect(ambience.isRunning()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx.bufferSources.every((s) => s.stopped)).toBe(true);

    const oscAfterStop = ctx.oscillators.length;
    const srcAfterStop = ctx.bufferSources.length;
    vi.advanceTimersByTime(20000);
    expect(ctx.oscillators.length).toBe(oscAfterStop);
    expect(ctx.bufferSources.length).toBe(srcAfterStop);

    ambience.dispose();
    bus.dispose();
  });

  it('integra com SoundManager: liga no 1º gesto, acompanha setTheme(), para em setMusicEnabled(false) e limpa em dispose()', () => {
    vi.useFakeTimers();
    const env = installMockWindow('suspended');
    const sm = new SoundManager({ sfxEnabled: true, musicEnabled: true });
    const ambience = sm.getAmbienceEngine();

    expect(ambience.getTheme()).toBe('meadow');
    expect(ambience.isRunning()).toBe(false);

    // 1º gesto desbloqueia e inicia música + paisagem sonora
    env.dispatchGesture('pointerdown');
    const ctx = env.getCtx()!;
    expect(ambience.isRunning()).toBe(true);

    // Trocar tema no SoundManager atualiza e faz crossfade no AmbienceEngine
    sm.setTheme('beach');
    expect(ambience.getTheme()).toBe('beach');
    expect(ambience.isRunning()).toBe(true);

    // Desligar música desliga o AmbienceEngine e zera agendamentos
    sm.setMusicEnabled(false);
    expect(ambience.isRunning()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    const oscWhenDisabled = ctx.oscillators.length;
    const srcWhenDisabled = ctx.bufferSources.length;
    ctx.currentTime += 5.0;
    vi.advanceTimersByTime(10000);
    expect(ctx.oscillators.length).toBe(oscWhenDisabled);
    expect(ctx.bufferSources.length).toBe(srcWhenDisabled);

    // Trocar tema enquanto desligado mantém tema sincronizado sem reiniciar áudio
    sm.setTheme('night');
    expect(ambience.getTheme()).toBe('night');
    expect(ambience.isRunning()).toBe(false);

    // Religar música retoma AmbienceEngine já no novo bioma
    sm.setMusicEnabled(true);
    expect(ambience.isRunning()).toBe(true);
    expect(ambience.getTheme()).toBe('night');

    // dispose() encerra AmbienceEngine e limpa timers
    sm.dispose();
    expect(ambience.isDisposed()).toBe(true);
    expect(ambience.isRunning()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
