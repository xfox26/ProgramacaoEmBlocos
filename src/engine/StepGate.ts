import { ExecutionCancelledError } from './ExecutionErrors';

interface PendingWaiter {
  resolve: () => void;
  reject: (reason: unknown) => void;
}

/**
 * Barreira assíncrona para o modo Passo a Passo (Debug).
 * Permite pausar antes de cada comando e cancelar instantaneamente ao resetar.
 */
export class StepGate {
  private pending: PendingWaiter | null = null;

  public isWaiting(): boolean {
    return this.pending !== null;
  }

  public waitNext(): Promise<void> {
    if (this.pending) {
      this.pending.reject(new ExecutionCancelledError());
      this.pending = null;
    }

    return new Promise<void>((resolve, reject) => {
      this.pending = { resolve, reject };
    });
  }

  public advance(): void {
    const current = this.pending;
    if (!current) return;
    this.pending = null;
    current.resolve();
  }

  public cancel(): void {
    const current = this.pending;
    if (!current) return;
    this.pending = null;
    current.reject(new ExecutionCancelledError());
  }
}
