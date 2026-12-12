import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { groupLevelsByBlock } from '../levels';
import type {
  BlockGroupId,
  CodingMode,
  LevelDefinition,
  LevelTheme,
  StarRating,
} from '../types';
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
  onUiClick?: () => void;
  theme?: LevelTheme;
}

interface BiomeMeta {
  icon: string;
  label: string;
  className: string;
}

const BIOME_META: Record<LevelTheme, BiomeMeta> = {
  meadow: { icon: '🌿', label: 'Prado', className: styles.biomeMeadow ?? '' },
  park: { icon: '🌇', label: 'Parque', className: styles.biomePark ?? '' },
  beach: { icon: '🏖️', label: 'Praia', className: styles.biomeBeach ?? '' },
  night: { icon: '🌙', label: 'Noite', className: styles.biomeNight ?? '' },
};

const BLOCK_COLOR_VARS: Record<
  BlockGroupId,
  { accent: string; accentDark: string; soft: string; nightSoft: string }
> = {
  A: { accent: '#22c55e', accentDark: '#15803d', soft: '#ecfdf5', nightSoft: 'rgba(34, 197, 94, 0.16)' },
  B: { accent: '#f59e0b', accentDark: '#b45309', soft: '#fffbeb', nightSoft: 'rgba(245, 158, 11, 0.16)' },
  C: { accent: '#8b5cf6', accentDark: '#6d28d9', soft: '#f5f3ff', nightSoft: 'rgba(139, 92, 246, 0.18)' },
  D: { accent: '#0ea5e9', accentDark: '#0369a1', soft: '#f0f9ff', nightSoft: 'rgba(14, 165, 233, 0.18)' },
  E: { accent: '#f43f5e', accentDark: '#be123c', soft: '#fff1f2', nightSoft: 'rgba(244, 63, 94, 0.18)' },
  F: { accent: '#14b8a6', accentDark: '#0f766e', soft: '#f0fdfa', nightSoft: 'rgba(20, 184, 166, 0.18)' },
  G: { accent: '#6366f1', accentDark: '#4338ca', soft: '#eef2ff', nightSoft: 'rgba(99, 102, 241, 0.2)' },
};

interface ChapterSection {
  chapterTitle: string | null;
  levels: LevelDefinition[];
}

function splitIntoChapterSections(groupLevels: readonly LevelDefinition[]): ChapterSection[] {
  const sections: ChapterSection[] = [];
  for (const level of groupLevels) {
    const title = level.storyChapter ?? null;
    const last = sections[sections.length - 1];
    if (!last || last.chapterTitle !== title) {
      sections.push({ chapterTitle: title, levels: [level] });
    } else {
      last.levels.push(level);
    }
  }
  return sections;
}

function chunkRows<T>(items: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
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
  onUiClick,
  theme,
}: LevelSelectModalProps) {
  const grouped = useMemo(() => groupLevelsByBlock(levels), [levels]);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const currentLevel = useMemo(
    () => levels.find((l) => l.id === currentLevelId),
    [currentLevelId, levels],
  );

  const currentGroupId: BlockGroupId = useMemo(() => {
    return currentLevel?.blockGroup ?? (currentLevel?.movementMode === 'free360' ? 'G' : 'A');
  }, [currentLevel]);

  const resolvedTheme: LevelTheme = theme ?? currentLevel?.theme ?? 'meadow';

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
  const activeGroupPercent =
    activeGroupMaxStars > 0 ? Math.round((activeGroupStars / activeGroupMaxStars) * 100) : 0;
  const activeBlockColors = BLOCK_COLOR_VARS[activeGroup.meta.id];
  const chapterSections = splitIntoChapterSections(activeGroup.levels);

  const handleClose = () => {
    onUiClick?.();
    onClose();
  };

  return (
    <div
      className={styles.backdrop}
      data-theme={resolvedTheme}
      role="dialog"
      aria-modal="true"
      aria-label="Escolher missão"
      onClick={handleClose}
    >
      <div
        ref={modalRef}
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>🗺️ Mapa de Aventura</h2>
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
            onClick={handleClose}
          >
            Fechar ✕
          </button>
        </div>

        {/* Flag-card tabs A-G with individual block color & star progress */}
        <div className={styles.tabs} role="tablist" aria-label="Blocos de missões">
          {grouped.map(({ meta, levels: groupLevels }) => {
            const isSelected = meta.id === activeGroup.meta.id;
            const isEmpty = groupLevels.length === 0;
            const groupStars = groupLevels.reduce(
              (sum, lvl) => sum + (activeStarsMap[lvl.id] ?? 0),
              0,
            );
            const groupMax = groupLevels.length * 3;
            const groupPct = groupMax > 0 ? Math.round((groupStars / groupMax) * 100) : 0;
            const completedCount = groupLevels.filter(
              (l) => (activeStarsMap[l.id] ?? 0) > 0,
            ).length;
            const allCleared = groupLevels.length > 0 && completedCount === groupLevels.length;
            const colors = BLOCK_COLOR_VARS[meta.id];

            return (
              <button
                key={meta.id}
                id={`tab-block-${meta.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-block={meta.id}
                style={
                  {
                    '--block-accent': colors.accent,
                    '--block-accent-dark': colors.accentDark,
                    '--block-soft': colors.soft,
                    '--block-night-soft': colors.nightSoft,
                  } as CSSProperties
                }
                className={[
                  styles.tabBtn,
                  isSelected ? styles.tabBtnActive : '',
                  isEmpty ? styles.tabBtnSoon : '',
                  allCleared ? styles.tabBtnDone : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  onUiClick?.();
                  setSelectedGroup(meta.id);
                }}
              >
                <span className={styles.tabFlagStrip} aria-hidden="true" />
                <span className={styles.tabTop}>
                  <span className={styles.tabIcon} aria-hidden="true">
                    {meta.icon}
                  </span>
                  <span className={styles.tabLabel}>{meta.label}</span>
                  {allCleared ? (
                    <span className={styles.tabClearedCheck} aria-label="Bloco completo">
                      ✓
                    </span>
                  ) : null}
                </span>
                {groupMax > 0 ? (
                  <span className={styles.tabProgressWrap}>
                    <span className={styles.tabStarsText}>
                      {groupStars}/{groupMax} {isHardcore ? '🔥' : '★'}
                    </span>
                    <span className={styles.tabProgressTrack} aria-hidden="true">
                      <span
                        className={styles.tabProgressFill}
                        style={{ width: `${groupPct}%` }}
                      />
                    </span>
                  </span>
                ) : (
                  <span className={styles.tabStarsText}>Em breve</span>
                )}
              </button>
            );
          })}
        </div>

        {/* World Header with Golden/Green Gradient Progress Bar */}
        <div
          className={styles.groupSummary}
          style={
            {
              '--world-accent': activeBlockColors.accent,
              '--world-accent-dark': activeBlockColors.accentDark,
            } as CSSProperties
          }
        >
          <div className={styles.groupSummaryTop}>
            <div className={styles.groupTitleCluster}>
              <span className={styles.worldIconBadge} aria-hidden="true">
                {activeGroup.meta.icon}
              </span>
              <div className={styles.groupSummaryText}>
                <h3 className={styles.groupTitle}>
                  {activeGroup.meta.label}: {activeGroup.meta.title}
                </h3>
                <p className={styles.groupDesc}>{activeGroup.meta.description}</p>
              </div>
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

          {activeGroup.levels.length > 0 ? (
            <div className={styles.worldProgressRow}>
              <div
                className={styles.worldProgressTrack}
                role="progressbar"
                aria-valuenow={activeGroupPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progresso do ${activeGroup.meta.label}: ${activeGroupPercent}%`}
              >
                <div
                  className={`${styles.worldProgressFill} ${
                    isHardcore ? styles.worldProgressFillHardcore : ''
                  }`}
                  style={{ width: `${activeGroupPercent}%` }}
                />
              </div>
              <span className={styles.worldProgressPct}>{activeGroupPercent}%</span>
            </div>
          ) : null}
        </div>

        {/* Winding Adventure Island Trail */}
        <div className={styles.scrollBody}>
          {activeGroup.levels.length === 0 ? (
            <div className={styles.emptyGroup}>
              Novas missões do <strong>{activeGroup.meta.label}</strong> estão planejadas no roadmap
              e serão desbloqueadas nas próximas etapas!
            </div>
          ) : (
            <div className={styles.mapCanvas}>
              {chapterSections.map((section, sectionIdx) => {
                const rows = chunkRows(section.levels, 2);
                const sectionStars = section.levels.reduce(
                  (sum, lvl) => sum + (activeStarsMap[lvl.id] ?? 0),
                  0,
                );
                const sectionMax = section.levels.length * 3;

                return (
                  <section
                    key={section.chapterTitle ?? `world-${activeGroup.meta.id}-${sectionIdx}`}
                    className={styles.chapterSection}
                  >
                    {section.chapterTitle ? (
                      <div className={styles.chapterBanner}>
                        <span className={styles.chapterFlagIcon} aria-hidden="true">
                          🏝️
                        </span>
                        <span className={styles.chapterBannerTitle}>{section.chapterTitle}</span>
                        <span className={styles.chapterBannerStars}>
                          {isHardcore ? '🔥' : '★'} {sectionStars}/{sectionMax}
                        </span>
                      </div>
                    ) : null}

                    <div className={styles.trailRows}>
                      {rows.map((rowLevels, rowIdx) => {
                        const isOddRow = rowIdx % 2 === 1;
                        const firstLevel = rowLevels[0]!;
                        const secondLevel = rowLevels[1];
                        const hasNextRow = rowIdx < rows.length - 1;
                        const lastInRow = secondLevel ?? firstLevel;
                        const firstCleared = (activeStarsMap[firstLevel.id] ?? 0) > 0;
                        const rowEndCleared = (activeStarsMap[lastInRow.id] ?? 0) > 0;

                        const renderIslandCard = (level: LevelDefinition) => {
                          const blockStars = starsByLevel[level.id] ?? 0;
                          const hardcoreStars = hardcoreStarsByLevel[level.id] ?? 0;
                          const primaryStars = isHardcore ? hardcoreStars : blockStars;
                          const isCurrent = level.id === currentLevelId;
                          const isCompleted = primaryStars > 0;
                          const isPerfect = primaryStars === 3;
                          const biome = BIOME_META[level.theme] ?? BIOME_META.meadow;

                          return (
                            <button
                              key={level.id}
                              id={`btn-select-${level.id}`}
                              type="button"
                              className={[
                                styles.islandCard,
                                isCompleted ? styles.islandCardCleared : '',
                                isPerfect ? styles.islandCardPerfect : '',
                                isCurrent ? styles.islandCardCurrent : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              onClick={() => {
                                onUiClick?.();
                                onSelectLevel(level);
                                onClose();
                              }}
                            >
                              {isCurrent ? (
                                <span
                                  className={styles.currentCatBadge}
                                  title="Você está nesta fase!"
                                >
                                  <span className={styles.currentCatEmoji} aria-hidden="true">
                                    🐱
                                  </span>
                                  <span className={styles.currentCatLabel}>Aqui</span>
                                </span>
                              ) : null}

                              <div className={styles.islandTopRow}>
                                <span
                                  className={[
                                    styles.orderMedallion,
                                    isPerfect
                                      ? styles.orderMedallionGold
                                      : isCompleted
                                        ? styles.orderMedallionGreen
                                        : isCurrent
                                          ? styles.orderMedallionCurrent
                                          : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' ')}
                                >
                                  {level.missionCode ?? level.order}
                                </span>

                                <span
                                  className={`${styles.biomeBadge} ${biome.className}`}
                                  title={`Bioma: ${biome.label}`}
                                >
                                  <span aria-hidden="true">{biome.icon}</span>
                                  <span>{biome.label}</span>
                                </span>
                              </div>

                              <div className={styles.islandCopy}>
                                <h4 className={styles.cardTitle}>{level.title}</h4>
                                <p className={styles.cardSub}>{level.subtitle}</p>
                              </div>

                              <div className={styles.islandFooter}>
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

                                <div className={styles.extraPills}>
                                  {hardcoreStars > 0 ? (
                                    <span
                                      className={styles.hardcorePill}
                                      title={`Modo Hardcore: ${hardcoreStars} de 3 estrelas`}
                                    >
                                      🔥{!isHardcore ? ` ${hardcoreStars}★` : ''}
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
                              </div>
                            </button>
                          );
                        };

                        return (
                          <div key={`row-${sectionIdx}-${rowIdx}`} className={styles.trailRowBlock}>
                            <div
                              className={`${styles.trailRow} ${
                                isOddRow ? styles.trailRowReverse : ''
                              }`}
                            >
                              <div className={styles.trailNodeSlot}>
                                {renderIslandCard(firstLevel)}
                              </div>

                              {secondLevel ? (
                                <>
                                  <div
                                    className={`${styles.connectorHorizontal} ${
                                      firstCleared ? styles.connectorLit : ''
                                    }`}
                                    aria-hidden="true"
                                  >
                                    <span className={styles.connectorDotsH} />
                                  </div>
                                  <div className={styles.trailNodeSlot}>
                                    {renderIslandCard(secondLevel)}
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className={styles.connectorSpacer} aria-hidden="true" />
                                  <div className={styles.trailNodeSpacer} aria-hidden="true" />
                                </>
                              )}
                            </div>

                            {hasNextRow ? (
                              <div
                                className={`${styles.connectorTurnRow} ${
                                  isOddRow ? styles.connectorTurnLeft : styles.connectorTurnRight
                                }`}
                                aria-hidden="true"
                              >
                                <div
                                  className={`${styles.connectorVertical} ${
                                    rowEndCleared ? styles.connectorLit : ''
                                  }`}
                                >
                                  <span className={styles.connectorDotsV} />
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </section>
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
              onUiClick?.();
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
