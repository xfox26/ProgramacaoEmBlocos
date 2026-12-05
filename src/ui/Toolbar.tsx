import type { ExecutionSpeed, ExecutionStatus, LoopIterationInfo } from '../types';
import styles from './Toolbar.module.css';

export interface ToolbarProps {
  status: ExecutionStatus;
  speed: ExecutionSpeed;
  isMuted: boolean;
  isPythonOpen: boolean;
  loopInfo?: LoopIterationInfo;
  onRun: () => void;
  onStep: () => void;
  onReset: () => void;
  onSpeedChange: (speed: ExecutionSpeed) => void;
  onToggleMute: () => void;
  onTogglePython: () => void;
}

const SPEED_OPTIONS: Array<{ value: ExecutionSpeed; label: string }> = [
  { value: 'slow', label: 'Lento' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Rápido' },
];

export function Toolbar({
  status,
  speed,
  isMuted,
  isPythonOpen,
  loopInfo,
  onRun,
  onStep,
  onReset,
  onSpeedChange,
  onToggleMute,
  onTogglePython,
}: ToolbarProps) {
  const isRunning = status === 'RUNNING';
  const isStepPaused = status === 'STEP_PAUSED';

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Controles de execução">
      <div className={styles.group}>
        <button
          id="btn-run"
          type="button"
          className={`${styles.btn} ${styles.btnRun}`}
          onClick={onRun}
          disabled={isRunning}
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
        >
          <span aria-hidden="true">⏭</span>
          <span>{isStepPaused ? 'Próximo Passo' : 'Passo a Passo'}</span>
        </button>

        <button
          id="btn-reset"
          type="button"
          className={`${styles.btn} ${styles.btnReset}`}
          onClick={onReset}
        >
          <span aria-hidden="true">⏹</span>
          <span>{isRunning || isStepPaused ? 'Parar / Resetar' : 'Resetar'}</span>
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
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          id="btn-toggle-mute"
          type="button"
          className={styles.btnSecondary + ' ' + styles.btn}
          aria-pressed={isMuted}
          onClick={onToggleMute}
          title={isMuted ? 'Ativar sons' : 'Silenciar sons'}
        >
          <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
          <span>{isMuted ? 'Mudo' : 'Som'}</span>
        </button>

        <button
          id="btn-toggle-python"
          type="button"
          className={`${styles.btn} ${styles.btnSecondary} ${
            isPythonOpen ? styles.btnActive : ''
          }`}
          aria-expanded={isPythonOpen}
          onClick={onTogglePython}
        >
          <span aria-hidden="true">{'</>'}</span>
          <span>Python</span>
        </button>
      </div>
    </div>
  );
}
