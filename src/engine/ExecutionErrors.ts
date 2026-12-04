import type { SimulationOutcome } from '../types';

export class ExecutionCancelledError extends Error {
  constructor(message = 'Execução interrompida pelo usuário.') {
    super(message);
    this.name = 'ExecutionCancelledError';
  }
}

export class InfiniteLoopError extends Error {
  constructor(
    message = 'Muitos passos seguidos! Verifique se algum laço de repetição ficou grande demais.',
  ) {
    super(message);
    this.name = 'InfiniteLoopError';
  }
}

export class ActionFailedError extends Error {
  public readonly outcome: SimulationOutcome;

  constructor(outcome: SimulationOutcome) {
    super(outcome.messagePtBr ?? 'O gatinho não conseguiu completar esse movimento.');
    this.name = 'ActionFailedError';
    this.outcome = outcome;
  }
}

export function isAbortLikeError(error: unknown): boolean {
  if (error instanceof ExecutionCancelledError) {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}
