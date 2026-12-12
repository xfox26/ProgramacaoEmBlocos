import type { CodingMode } from '../types';
import styles from './LevelHeader.module.css';

export interface LevelHeaderProps {
  levelOrder: number;
  missionCode?: string;
  codingMode?: CodingMode;
  levelTitle: string;
  levelSubtitle: string;
  blocksUsed: number;
  idealBlockCount: number;
  onOpenLevelSelect: () => void;
  onRequestHint: () => void;
  onUiClick?: () => void;
}

export function LevelHeader({
  levelOrder,
  missionCode,
  codingMode = 'blocks',
  levelTitle,
  levelSubtitle,
  blocksUsed,
  idealBlockCount,
  onOpenLevelSelect,
  onRequestHint,
  onUiClick,
}: LevelHeaderProps) {
  const isHardcore = codingMode === 'python_hardcore';
  const isOptimal = blocksUsed > 0 && blocksUsed <= idealBlockCount;
  const isOverIdeal = blocksUsed > idealBlockCount;

  const liveStars = blocksUsed === 0 ? 0 : isOptimal ? 3 : 2;
  const unitLabel = isHardcore ? 'linhas' : 'blocos';

  const counterClassName = [
    styles.blockCounter,
    isOptimal ? styles.blockCounterOptimal : '',
    isOverIdeal ? styles.blockCounterOver : '',
  ]
    .filter(Boolean)
    .join(' ');

  const starStatusLabel =
    blocksUsed === 0
      ? `Meta de 3 estrelas: até ${idealBlockCount} ${unitLabel}`
      : isOptimal
        ? `Dentro da meta de 3 estrelas (${blocksUsed} de ${idealBlockCount} ${unitLabel})`
        : `Acima da meta ideal de 3 estrelas (${blocksUsed} de ${idealBlockCount} ${unitLabel}, vale 2 estrelas)`;

  return (
    <div className={styles.header}>
      <div className={styles.identity}>
        <button
          id="btn-level-select"
          type="button"
          className={`${styles.levelButton} ${isHardcore ? styles.levelButtonHardcore : ''}`}
          onClick={() => {
            onUiClick?.();
            onOpenLevelSelect();
          }}
          title="Abrir mapa de fases e escolher outra missão"
        >
          <span aria-hidden="true">{isHardcore ? '🔥' : '🗺️'}</span>
          <span>Fases</span>
          <span className={styles.missionPill}>{missionCode ?? levelOrder}</span>
          <span className={styles.chevron} aria-hidden="true">
            ▾
          </span>
        </button>

        <div className={styles.titles}>
          <h1 className={styles.title}>{levelTitle}</h1>
          <p className={styles.subtitle} title={levelSubtitle}>
            {levelSubtitle}
          </p>
        </div>
      </div>

      <div className={styles.actions}>
        <span
          className={counterClassName}
          title={starStatusLabel}
          aria-live="polite"
          aria-label={starStatusLabel}
        >
          <span className={styles.counterText}>
            {isHardcore ? 'Linhas' : 'Blocos'}: {blocksUsed} / {idealBlockCount}
          </span>
          <span className={styles.miniStars} aria-hidden="true">
            {[1, 2, 3].map((starIdx) => {
              const filled = starIdx <= liveStars;
              return (
                <span
                  key={starIdx}
                  className={
                    filled
                      ? styles.miniStarFilled
                      : blocksUsed === 0
                        ? styles.miniStarIdle
                        : styles.miniStarEmpty
                  }
                >
                  {filled ? '★' : '☆'}
                </span>
              );
            })}
          </span>
        </span>

        <button
          id="btn-hint"
          type="button"
          className={styles.hintButton}
          onClick={() => {
            onUiClick?.();
            onRequestHint();
          }}
          title="Pedir uma dica amigável para esta missão"
        >
          <span aria-hidden="true">💡</span>
          <span>Dica</span>
        </button>
      </div>
    </div>
  );
}
