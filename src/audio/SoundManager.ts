/**
 * Sintetizador de efeitos sonoros leves via Web Audio API (0 KB de arquivos externos).
 * Degrada silenciosamente se AudioContext não estiver disponível.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public playSnap(): void {
    this.playTone(440, 0.055, 'sine', 0.08, 560);
  }

  public playStep(): void {
    this.playTone(320, 0.07, 'triangle', 0.09, 360);
  }

  public playJump(): void {
    this.playTone(340, 0.16, 'sine', 0.11, 680);
  }

  public playCollect(): void {
    this.playTone(587.33, 0.09, 'sine', 0.12);
    this.playTone(880, 0.16, 'sine', 0.12, undefined, 0.07);
  }

  public playBump(): void {
    this.playTone(190, 0.16, 'sawtooth', 0.07, 110);
  }

  public playSplash(): void {
    this.playTone(280, 0.2, 'sine', 0.1, 130);
  }

  public playMeow(): void {
    this.playTone(540, 0.14, 'triangle', 0.11, 780);
    this.playTone(760, 0.16, 'triangle', 0.1, 480, 0.11);
  }

  public playAlert(): void {
    this.playTone(260, 0.1, 'sawtooth', 0.08, 190);
    this.playTone(240, 0.14, 'sawtooth', 0.09, 150, 0.11);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.16, 'triangle', 0.12, undefined, idx * 0.09);
    });
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
    delaySec = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }
}
