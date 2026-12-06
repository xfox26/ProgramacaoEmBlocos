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
}: LevelHeaderProps) {
  const isHardcore = codingMode === 'python_hardcore';
  const isOptimal = blocksUsed > 0 && blocksUsed <= idealBlockCount;
  const isOverIdeal = blocksUsed > idealBlockCount;

  const counterClassName = [
    styles.blockCounter,
    isOptimal ? styles.blockCounterOptimal : '',
    isOverIdeal ? styles.blockCounterOver : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={styles.header}>
      <div className={styles.identity}>
        <button
          id="btn-level-select"
          type="button"
          className={styles.levelButton}
          onClick={onOpenLevelSelect}
          title="Escolher outra missão"
        >
          <span aria-hidden="true">{isHardcore ? '🔥' : '🐾'}</span>
          <span>Missão {missionCode ?? levelOrder} ▾</span>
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
          title={`Use até ${idealBlockCount} ${isHardcore ? 'linhas' : 'blocos'} para ganhar 3 estrelas`}
          aria-live="polite"
        >
          <span>
            {isHardcore ? 'Linhas' : 'Blocos'}: {blocksUsed} / {idealBlockCount}
          </span>
          <span aria-hidden="true">{isHardcore ? '🔥' : '⭐'}</span>
        </span>

        <button
          id="btn-hint"
          type="button"
          className={styles.hintButton}
          onClick={onRequestHint}
        >
          <span aria-hidden="true">💡</span>
          <span>Dica</span>
        </button>
      </div>
    </div>
  );
}
