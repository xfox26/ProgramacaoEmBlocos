import { useEffect } from 'react';
import type { LevelDefinition, StarRating } from '../types';
import styles from './LevelSelectModal.module.css';

export interface LevelSelectModalProps {
  isOpen: boolean;
  levels: readonly LevelDefinition[];
  currentLevelId: string;
  starsByLevel: Record<string, StarRating>;
  onSelectLevel: (level: LevelDefinition) => void;
  onClose: () => void;
}

export function LevelSelectModal({
  isOpen,
  levels,
  currentLevelId,
  starsByLevel,
  onSelectLevel,
  onClose,
}: LevelSelectModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Escolher fase"
      onClick={onClose}
    >
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>🐾 Escolher Fase</h2>
          <button
            id="btn-close-level-select"
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
          >
            Fechar ✕
          </button>
        </div>

        <div className={styles.list}>
          {levels.map((level) => {
            const stars = starsByLevel[level.id] ?? 0;
            const isCurrent = level.id === currentLevelId;

            return (
              <button
                key={level.id}
                id={`btn-select-${level.id}`}
                type="button"
                className={`${styles.card} ${isCurrent ? styles.cardCurrent : ''}`}
                onClick={() => {
                  onSelectLevel(level);
                  onClose();
                }}
              >
                <div className={styles.cardMain}>
                  <span className={styles.orderBadge}>{level.order}</span>
                  <div>
                    <h3 className={styles.cardTitle}>{level.title}</h3>
                    <p className={styles.cardSub}>{level.subtitle}</p>
                  </div>
                </div>

                <div className={styles.stars} aria-label={`${stars} de 3 estrelas`}>
                  {[1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className={idx <= stars ? styles.starFilled : styles.starEmpty}
                    >
                      ★
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
