import { useEffect, useMemo, useRef, useState } from 'react';
import { groupLevelsByBlock } from '../levels';
import type { BlockGroupId, CodingMode, LevelDefinition, StarRating } from '../types';
import styles from './LevelSelectModal.module.css';

export interface LevelSelectModalProps {
  isOpen: boolean;
  levels: readonly LevelDefinition[];
  currentLevelId: string;
  codingMode: CodingMode;
  starsByLevel: Record<string, StarRating>;
  hardcoreStarsByLevel: Record<string, StarRating>;
  onSelectLevel: (level: LevelDefinition) => void;
  onToggleCodingMode: () => void;
  onClose: () => void;
}

export function LevelSelectModal({
  isOpen,
  levels,
  currentLevelId,
  codingMode,
  starsByLevel,
  hardcoreStarsByLevel,
  onSelectLevel,
  onToggleCodingMode,
  onClose,
}: LevelSelectModalProps) {
  const grouped = useMemo(() => groupLevelsByBlock(levels), [levels]);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const currentGroupId: BlockGroupId = useMemo(() => {
    const current = levels.find((l) => l.id === currentLevelId);
    return current?.blockGroup ?? (current?.movementMode === 'free360' ? 'G' : 'A');
  }, [currentLevelId, levels]);

  const [selectedGroup, setSelectedGroup] = useState<BlockGroupId>(currentGroupId);

  const totalStarsEarned = useMemo(
    () => levels.reduce((sum, lvl) => sum + (starsByLevel[lvl.id] ?? 0), 0),
    [levels, starsByLevel],
  );
  const totalHardcoreStars = useMemo(
    () => levels.reduce((sum, lvl) => sum + (hardcoreStarsByLevel[lvl.id] ?? 0), 0),
    [levels, hardcoreStarsByLevel],
  );
  const totalStarsMax = levels.length * 3;
  const isHardcore = codingMode === 'python_hardcore';

  useEffect(() => {
    if (isOpen) {
      setSelectedGroup(currentGroupId);
      requestAnimationFrame(() => closeBtnRef.current?.focus());
    }
  }, [isOpen, currentGroupId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeGroup = grouped.find((g) => g.meta.id === selectedGroup) ?? grouped[0]!;
  const activeStarsMap = isHardcore ? hardcoreStarsByLevel : starsByLevel;
  const activeGroupStars = activeGroup.levels.reduce(
    (sum, lvl) => sum + (activeStarsMap[lvl.id] ?? 0),
    0,
  );
  const activeGroupMaxStars = activeGroup.levels.length * 3;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Escolher missão"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>🐾 Mapa de Missões</h2>
            <span className={styles.totalStarsBadge} title="Estrelas conquistadas no modo Blocos">
              <span aria-hidden="true">★</span>
              <span>
                {totalStarsEarned} / {totalStarsMax}
              </span>
            </span>
            <span
              className={styles.totalHardcoreBadge}
              title="Estrelas conquistadas no Modo Hardcore (Python Puro)"
            >
              <span aria-hidden="true">🔥</span>
              <span>
                {totalHardcoreStars} / {totalStarsMax}
              </span>
            </span>
          </div>
          <button
            ref={closeBtnRef}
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
            const completedCount = groupLevels.filter(
              (l) => (activeStarsMap[l.id] ?? 0) > 0,
            ).length;
            const allCleared = groupLevels.length > 0 && completedCount === groupLevels.length;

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
                  allCleared ? styles.tabBtnDone : '',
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
          <div className={styles.groupSummaryText}>
            <h3 className={styles.groupTitle}>
              {activeGroup.meta.label}: {activeGroup.meta.title}
            </h3>
            <p className={styles.groupDesc}>{activeGroup.meta.description}</p>
          </div>
          <div className={styles.groupBadges}>
            {activeGroup.levels.length > 0 ? (
              <span className={styles.groupStarBadge}>
                {isHardcore ? '🔥' : '★'} {activeGroupStars}/{activeGroupMaxStars}
              </span>
            ) : null}
            <span className={styles.groupModeBadge}>{activeGroup.meta.modeLabel}</span>
          </div>
        </div>

        <div className={styles.scrollBody}>
          {activeGroup.levels.length === 0 ? (
            <div className={styles.emptyGroup}>
              Novas missões do <strong>{activeGroup.meta.label}</strong> estão planejadas no roadmap
              e serão desbloqueadas nas próximas etapas!
            </div>
          ) : (
            <div className={styles.list}>
              {activeGroup.levels.map((level, index) => {
                const blockStars = starsByLevel[level.id] ?? 0;
                const hardcoreStars = hardcoreStarsByLevel[level.id] ?? 0;
                const primaryStars = isHardcore ? hardcoreStars : blockStars;
                const isCurrent = level.id === currentLevelId;
                const prevChapter =
                  index > 0 ? activeGroup.levels[index - 1]?.storyChapter : undefined;
                const showChapterHeader =
                  Boolean(level.storyChapter) && level.storyChapter !== prevChapter;

                return (
                  <div key={level.id} className={styles.cardGroup}>
                    {showChapterHeader ? (
                      <div className={styles.chapterHeading}>{level.storyChapter}</div>
                    ) : null}
                    <button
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
                        <div className={styles.cardCopy}>
                          <h3 className={styles.cardTitle}>{level.title}</h3>
                          <p className={styles.cardSub}>{level.subtitle}</p>
                        </div>
                      </div>

                      <div className={styles.cardRatings}>
                        <div
                          className={styles.stars}
                          aria-label={`${primaryStars} de 3 estrelas`}
                        >
                          {[1, 2, 3].map((idx) => (
                            <span
                              key={idx}
                              className={
                                idx <= primaryStars ? styles.starFilled : styles.starEmpty
                              }
                            >
                              ★
                            </span>
                          ))}
                        </div>
                        {hardcoreStars > 0 && !isHardcore ? (
                          <span
                            className={styles.hardcorePill}
                            title={`Modo Hardcore: ${hardcoreStars} de 3 estrelas`}
                          >
                            🔥 {hardcoreStars}★
                          </span>
                        ) : null}
                        {blockStars > 0 && isHardcore ? (
                          <span
                            className={styles.blocksPill}
                            title={`Modo Blocos: ${blockStars} de 3 estrelas`}
                          >
                            🧩 {blockStars}★
                          </span>
                        ) : null}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={styles.hardcoreNote}>
          <span>
            {isHardcore
              ? '🔥 Modo Hardcore ativo: todas as missões A–G jogáveis em Python puro com medalhas próprias!'
              : '🔥 Modo Hardcore disponível: alterne para resolver qualquer missão digitando Python puro!'}
          </span>
          <button
            id="btn-modal-toggle-hardcore"
            type="button"
            className={styles.hardcoreFooterBtn}
            onClick={() => {
              onToggleCodingMode();
              onClose();
            }}
          >
            {isHardcore ? '🧩 Voltar p/ Blocos' : '🔥 Jogar Hardcore'}
          </button>
        </div>
      </div>
    </div>
  );
}
