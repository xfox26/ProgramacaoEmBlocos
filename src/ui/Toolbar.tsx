import type {
  CodingMode,
  ExecutionSpeed,
  ExecutionStatus,
  GraphicsQuality,
  LoopIterationInfo,
} from '../types';
import styles from './Toolbar.module.css';

export interface ToolbarProps {
  status: ExecutionStatus;
  codingMode: CodingMode;
  speed: ExecutionSpeed;
  blocksUsed: number;
  isMuted: boolean;
  sfxEnabled?: boolean;
  musicEnabled?: boolean;
  graphicsQuality?: GraphicsQuality;
  isPythonOpen: boolean;
  loopInfo?: LoopIterationInfo;
  onRun: () => void;
  onStep: () => void;
  onReset: () => void;
  onClearBlocks: () => void;
  onSpeedChange: (speed: ExecutionSpeed) => void;
  onToggleMute: () => void;
  onToggleSfx?: () => void;
  onToggleMusic?: () => void;
  onToggleQuality?: () => void;
  onTogglePython: () => void;
  onToggleCodingMode: () => void;
  onUiClick?: () => void;
}

const SPEED_OPTIONS: Array<{
  value: ExecutionSpeed;
  icon: string;
  label: string;
  title: string;
}> = [
  { value: 'slow', icon: '🐢', label: '0.5×', title: 'Velocidade Lenta (0.5×)' },
  { value: 'normal', icon: '🐱', label: '1×', title: 'Velocidade Normal (1×)' },
  { value: 'fast', icon: '⚡', label: '2×', title: 'Velocidade Turbo (2×)' },
];

export function Toolbar({
  status,
  codingMode,
  speed,
  blocksUsed,
  isMuted,
  sfxEnabled,
  musicEnabled,
  graphicsQuality = 'high',
  isPythonOpen,
  loopInfo,
  onRun,
  onStep,
  onReset,
  onClearBlocks,
  onSpeedChange,
  onToggleMute,
  onToggleSfx,
  onToggleMusic,
  onToggleQuality,
  onTogglePython,
  onToggleCodingMode,
  onUiClick,
}: ToolbarProps) {
  const isRunning = status === 'RUNNING';
  const isStepPaused = status === 'STEP_PAUSED';
  const isBusy = isRunning || isStepPaused;
  const isHardcore = codingMode === 'python_hardcore';
  const isReadyToRun = status === 'IDLE' && blocksUsed > 0;

  const effectiveSfxEnabled = sfxEnabled ?? !isMuted;
  const effectiveMusicEnabled = musicEnabled ?? !isMuted;
  const isLowQuality = graphicsQuality === 'low';

  const handleToggleSfx = () => {
    onUiClick?.();
    if (onToggleSfx) {
      onToggleSfx();
    } else {
      onToggleMute();
    }
  };

  const handleToggleMusic = () => {
    onUiClick?.();
    if (onToggleMusic) {
      onToggleMusic();
    } else {
      onToggleMute();
    }
  };

  const handleToggleQuality = () => {
    onUiClick?.();
    onToggleQuality?.();
  };

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Controles de execução">
      <div className={styles.group}>
        <button
          id="btn-run"
          type="button"
          className={`${styles.btn} ${styles.btnRun} ${isReadyToRun ? styles.btnRunReady : ''}`}
          onClick={() => {
            onUiClick?.();
            onRun();
          }}
          disabled={isRunning}
          title={isHardcore ? 'Executar código Python (Ctrl+Enter)' : 'Executar blocos (Ctrl+Enter)'}
        >
          <span aria-hidden="true">▶</span>
          <span>{isStepPaused ? 'Continuar' : 'Executar'}</span>
        </button>

        <button
          id="btn-step"
          type="button"
          className={`${styles.btn} ${styles.btnStep}`}
          onClick={() => {
            onUiClick?.();
            onStep();
          }}
          disabled={isRunning}
          title="Executar um comando por vez"
        >
          <span aria-hidden="true">⏭</span>
          <span>{isStepPaused ? 'Próximo' : 'Passo a Passo'}</span>
        </button>

        <button
          id="btn-reset"
          type="button"
          className={`${styles.btn} ${isBusy ? styles.btnStop : styles.btnReset}`}
          onClick={() => {
            onUiClick?.();
            onReset();
          }}
          title="Parar e voltar o gatinho ao início (Esc)"
        >
          <span aria-hidden="true">⏹</span>
          <span>{isBusy ? 'Parar' : 'Resetar'}</span>
        </button>

        <button
          id="btn-clear-blocks"
          type="button"
          className={`${styles.btn} ${styles.btnSecondary}`}
          onClick={() => {
            onUiClick?.();
            onClearBlocks();
          }}
          disabled={isBusy || blocksUsed === 0}
          title={isHardcore ? 'Limpar código Python desta fase' : 'Limpar todos os blocos desta fase'}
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
        <button
          id="btn-toggle-hardcore"
          type="button"
          className={`${styles.btn} ${
            isHardcore ? styles.btnHardcoreActive : styles.btnHardcore
          }`}
          aria-pressed={isHardcore}
          disabled={isBusy}
          onClick={() => {
            onUiClick?.();
            onToggleCodingMode();
          }}
          title={
            isHardcore
              ? 'Voltar para o modo de programação em Blocos'
              : 'Ativar Modo Hardcore: resolva digitando somente código Python!'
          }
        >
          <span aria-hidden="true">{isHardcore ? '🧩' : '🔥'}</span>
          <span>{isHardcore ? 'Blocos' : 'Hardcore'}</span>
        </button>

        <div className={styles.speedGroup} role="group" aria-label="Velocidade da animação">
          {SPEED_OPTIONS.map((option) => (
            <button
              key={option.value}
              id={`btn-speed-${option.value}`}
              type="button"
              className={`${styles.speedBtn} ${
                speed === option.value ? styles.speedBtnActive : ''
              }`}
              aria-pressed={speed === option.value}
              onClick={() => {
                onUiClick?.();
                onSpeedChange(option.value);
              }}
              title={option.title}
            >
              <span aria-hidden="true">{option.icon}</span>
              <span>{option.label}</span>
            </button>
          ))}
        </div>

        <div className={styles.utilityGroup} role="group" aria-label="Áudio e desempenho">
          <button
            id="btn-toggle-mute"
            type="button"
            className={`${styles.btn} ${styles.btnCompact} ${
              effectiveSfxEnabled ? styles.btnAudioOn : styles.btnToggleOff
            }`}
            aria-pressed={effectiveSfxEnabled}
            aria-label={
              effectiveSfxEnabled ? 'Desativar efeitos sonoros (SFX)' : 'Ativar efeitos sonoros (SFX)'
            }
            onClick={handleToggleSfx}
            title={
              effectiveSfxEnabled
                ? 'Efeitos sonoros (SFX) ligados — clique para silenciar'
                : 'Efeitos sonoros (SFX) desligados — clique para ativar'
            }
          >
            <span aria-hidden="true">{effectiveSfxEnabled ? '🔊' : '🔇'}</span>
            <span className={styles.hideSmall}>SFX</span>
          </button>

          <button
            id="btn-toggle-music"
            type="button"
            className={`${styles.btn} ${styles.btnCompact} ${
              effectiveMusicEnabled ? styles.btnMusicOn : styles.btnToggleOff
            }`}
            aria-pressed={effectiveMusicEnabled}
            aria-label={
              effectiveMusicEnabled ? 'Desativar música de fundo' : 'Ativar música de fundo'
            }
            onClick={handleToggleMusic}
            title={
              effectiveMusicEnabled
                ? 'Música de fundo ligada — clique para pausar'
                : 'Música de fundo desligada — clique para tocar'
            }
          >
            <span
              className={!effectiveMusicEnabled ? styles.iconMuted : undefined}
              aria-hidden="true"
            >
              🎵
            </span>
            <span className={styles.hideSmall}>
              {effectiveMusicEnabled ? 'Música' : 'Sem música'}
            </span>
          </button>

          <button
            id="btn-toggle-quality"
            type="button"
            className={`${styles.btn} ${styles.btnCompact} ${
              isLowQuality ? styles.btnQualityLow : styles.btnQualityHigh
            }`}
            aria-pressed={isLowQuality}
            aria-label={
              isLowQuality
                ? 'Qualidade gráfica: Leve. Clique para mudar para Alto'
                : 'Qualidade gráfica: Alto. Clique para mudar para Leve'
            }
            onClick={handleToggleQuality}
            title={
              isLowQuality
                ? 'Qualidade Gráfica: Leve (otimizado para notebooks e tablets). Clique para voltar ao modo Alto.'
                : 'Qualidade Gráfica: Alto (sombras e efeitos completos). Clique para ativar modo Leve em notebooks e tablets.'
            }
          >
            <span aria-hidden="true">{isLowQuality ? '🍃' : '⚡'}</span>
            <span className={styles.hideSmall}>{isLowQuality ? 'Leve' : 'Alto'}</span>
          </button>
        </div>

        {!isHardcore ? (
          <button
            id="btn-toggle-python"
            type="button"
            className={`${styles.btn} ${styles.btnSecondary} ${styles.desktopOnly} ${
              isPythonOpen ? styles.btnActive : ''
            }`}
            aria-expanded={isPythonOpen}
            onClick={() => {
              onUiClick?.();
              onTogglePython();
            }}
            title={
              isPythonOpen ? 'Ocultar painel de código Python' : 'Mostrar painel de código Python'
            }
          >
            <span aria-hidden="true">{'</>'}</span>
            <span>Python</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
