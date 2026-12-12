export type NoiseColor = 'white' | 'pink' | 'brown';

const DEFAULT_NOISE_DURATION_SEC = 2;

/**
 * Gera e mantém em cache (lazy) buffers curtos de ruído colorido (white, pink, brown)
 * para síntese de foley (grama, areia, água, arrasto de caixa e vento suave).
 */
export class NoiseBank {
  private readonly durationSec: number;
  private boundContext: AudioContext | null = null;
  private readonly cache = new Map<NoiseColor, AudioBuffer>();

  constructor(durationSec = DEFAULT_NOISE_DURATION_SEC) {
    this.durationSec = Math.max(0.25, durationSec);
  }

  public getBuffer(ctx: AudioContext, color: NoiseColor): AudioBuffer | null {
    if (typeof ctx.createBuffer !== 'function') {
      return null;
    }

    if (this.boundContext !== ctx) {
      this.cache.clear();
      this.boundContext = ctx;
    }

    const existing = this.cache.get(color);
    if (existing) {
      return existing;
    }

    const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
    const frameCount = Math.max(1, Math.floor(sampleRate * this.durationSec));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const channel = buffer.getChannelData(0);

    this.fillNoise(channel, color);
    this.cache.set(color, buffer);
    return buffer;
  }

  public clear(): void {
    this.cache.clear();
    this.boundContext = null;
  }

  private fillNoise(target: Float32Array, color: NoiseColor): void {
    // PRNG determinístico leve (xorshift32) para geração rápida e reprodutível.
    let seed = color === 'white' ? 0x13579bdf : color === 'pink' ? 0x2468ace1 : 0x369cf258;
    const nextSigned = (): number => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) / 0xffffffff) * 2 - 1;
    };

    if (color === 'white') {
      for (let i = 0; i < target.length; i += 1) {
        target[i] = nextSigned();
      }
      return;
    }

    if (color === 'pink') {
      // Filtro de aproximação de Paul Kellet (-3 dB/oitava).
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;

      for (let i = 0; i < target.length; i += 1) {
        const white = nextSigned();
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        target[i] = Math.max(-1, Math.min(1, pink));
      }
      return;
    }

    // Brown noise (-6 dB/oitava via integrador com vazamento).
    let lastOut = 0;
    for (let i = 0; i < target.length; i += 1) {
      const white = nextSigned();
      lastOut = (lastOut + 0.02 * white) / 1.02;
      target[i] = Math.max(-1, Math.min(1, lastOut * 3.5));
    }
  }
}
