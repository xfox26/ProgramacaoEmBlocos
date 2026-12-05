import { useEffect, useMemo, useState } from 'react';
import { groupLevelsByBlock } from '../levels';
import type { BlockGroupId, LevelDefinition, StarRating } from '../types';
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
  const grouped = useMemo(() => groupLevelsByBlock(levels), [levels]);

  const currentGroupId: BlockGroupId = useMemo(() => {
    const current = levels.find((l) => l.id === currentLevelId);
    return current?.blockGroup ?? (current?.movementMode === 'free360' ? 'G' : 'A');
  }, [currentLevelId, levels]);

  const [selectedGroup, setSelectedGroup] = useState<BlockGroupId>(currentGroupId);

  useEffect(() => {
    if (isOpen) {
      setSelectedGroup(currentGroupId);
    }
  }, [isOpen, currentGroupId]);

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

  const activeGroup = grouped.find((g) => g.meta.id === selectedGroup) ?? grouped[0]!;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Escolher missão"
      onClick={onClose}
    >
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>🐾 Mapa de Missões</h2>
          <button
            id="btn-close-level-select"
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
          >
            Fechar ✕
          </button>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Blocos de missões">
          {grouped.map(({ meta, levels: groupLevels }) => {
            const isSelected = meta.id === activeGroup.meta.id;
            const isEmpty = groupLevels.length === 0;
            return (
              <button
                key={meta.id}
                id={`tab-block-${meta.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={[
                  styles.tabBtn,
                  isSelected ? styles.tabBtnActive : '',
                  isEmpty ? styles.tabBtnSoon : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setSelectedGroup(meta.id)}
              >
                <span aria-hidden="true">{meta.icon}</span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.groupSummary}>
          <div>
            <h3 className={styles.groupTitle}>
              {activeGroup.meta.label}: {activeGroup.meta.title}
            </h3>
            <p className={styles.groupDesc}>{activeGroup.meta.description}</p>
          </div>
          <span className={styles.groupModeBadge}>{activeGroup.meta.modeLabel}</span>
        </div>

        {activeGroup.levels.length === 0 ? (
          <div className={styles.emptyGroup}>
            Novas missões do <strong>{activeGroup.meta.label}</strong> estão planejadas no roadmap
            e serão desbloqueadas nas próximas etapas!
          </div>
        ) : (
          <div className={styles.list}>
            {activeGroup.levels.map((level) => {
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
                    <span className={styles.orderBadge}>
                      {level.missionCode ?? level.order}
                    </span>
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
        )}

        <div className={styles.hardcoreNote}>
          <span>🔥 Em breve: Modo Hardcore — resolva todas as missões digitando Python puro!</span>
        </div>
      </div>
    </div>
  );
}
