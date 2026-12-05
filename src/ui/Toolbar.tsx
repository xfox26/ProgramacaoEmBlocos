import type { ExecutionSpeed, ExecutionStatus, LoopIterationInfo } from '../types';
import styles from './Toolbar.module.css';

export interface ToolbarProps {
  status: ExecutionStatus;
  speed: ExecutionSpeed;
  blocksUsed: number;
  isMuted: boolean;
  isPythonOpen: boolean;
  loopInfo?: LoopIterationInfo;
  onRun: () => void;
  onStep: () => void;
  onReset: () => void;
  onClearBlocks: () => void;
  onSpeedChange: (speed: ExecutionSpeed) => void;
  onToggleMute: () => void;
  onTogglePython: () => void;
}

const SPEED_OPTIONS: Array<{ value: ExecutionSpeed; label: string; shortLabel: string }> = [
  { value: 'slow', label: 'Lento', shortLabel: '0.5×' },
  { value: 'normal', label: 'Normal', shortLabel: '1×' },
  { value: 'fast', label: 'Rápido', shortLabel: '2×' },
];

export function Toolbar({
  status,
  speed,
  blocksUsed,
  isMuted,
  isPythonOpen,
  loopInfo,
  onRun,
  onStep,
  onReset,
  onClearBlocks,
  onSpeedChange,
  onToggleMute,
  onTogglePython,
}: ToolbarProps) {
  const isRunning = status === 'RUNNING';
  const isStepPaused = status === 'STEP_PAUSED';
  const isBusy = isRunning || isStepPaused;

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Controles de execução">
      <div className={styles.group}>
        <button
          id="btn-run"
          type="button"
          className={`${styles.btn} ${styles.btnRun}`}
          onClick={onRun}
          disabled={isRunning}
          title="Executar blocos (Ctrl+Enter)"
        >
          <span aria-hidden="true">▶</span>
          <span>{isStepPaused ? 'Continuar' : 'Executar'}</span>
        </button>

        <button
          id="btn-step"
          type="button"
          className={`${styles.btn} ${styles.btnStep}`}
          onClick={onStep}
          disabled={isRunning}
          title="Executar um comando por vez"
        >
          <span aria-hidden="true">⏭</span>
          <span>{isStepPaused ? 'Próximo' : 'Passo a Passo'}</span>
        </button>

        <button
          id="btn-reset"
          type="button"
          className={`${styles.btn} ${styles.btnReset}`}
          onClick={onReset}
          title="Parar e voltar o gatinho ao início (Esc)"
        >
          <span aria-hidden="true">⏹</span>
          <span>{isBusy ? 'Parar' : 'Resetar'}</span>
        </button>

        <button
          id="btn-clear-blocks"
          type="button"
          className={`${styles.btn} ${styles.btnSecondary}`}
          onClick={onClearBlocks}
          disabled={isBusy || blocksUsed === 0}
          title="Limpar todos os blocos desta fase"
        >
          <span aria-hidden="true">🧹</span>
          <span className={styles.hideSmall}>Limpar</span>
        </button>

        {loopInfo ? (
          <span className={styles.loopBadge} aria-live="polite">
            <span aria-hidden="true">🔁</span>
            <span>
              {loopInfo.total !== undefined
                ? `Volta ${loopInfo.current} de ${loopInfo.total}`
                : `Passo ${loopInfo.current}`}
            </span>
          </span>
        ) : null}
      </div>

      <div className={styles.group}>
        <div className={styles.speedGroup} role="group" aria-label="Velocidade da animação">
          <span className={styles.speedLabel}>Velocidade:</span>
          {SPEED_OPTIONS.map((option) => (
            <button
              key={option.value}
              id={`btn-speed-${option.value}`}
              type="button"
              className={`${styles.speedBtn} ${
                speed === option.value ? styles.speedBtnActive : ''
              }`}
              aria-pressed={speed === option.value}
              onClick={() => onSpeedChange(option.value)}
              title={`Velocidade: ${option.label}`}
            >
              <span className={styles.labelDesktop}>{option.label}</span>
              <span className={styles.labelCompact}>{option.shortLabel}</span>
            </button>
          ))}
        </div>

        <button
          id="btn-toggle-mute"
          type="button"
          className={`${styles.btnSecondary} ${styles.btn}`}
          aria-pressed={isMuted}
          onClick={onToggleMute}
          title={isMuted ? 'Ativar sons' : 'Silenciar sons'}
        >
          <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
          <span className={styles.hideSmall}>{isMuted ? 'Mudo' : 'Som'}</span>
        </button>

        <button
          id="btn-toggle-python"
          type="button"
          className={`${styles.btn} ${styles.btnSecondary} ${styles.desktopOnly} ${
            isPythonOpen ? styles.btnActive : ''
          }`}
          aria-expanded={isPythonOpen}
          onClick={onTogglePython}
          title={isPythonOpen ? 'Ocultar painel de código Python' : 'Mostrar painel de código Python'}
        >
          <span aria-hidden="true">{'</>'}</span>
          <span>Python</span>
        </button>
      </div>
    </div>
  );
}
