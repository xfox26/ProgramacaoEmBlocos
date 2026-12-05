import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundManager } from '../audio';
import { MVP_LEVELS, getLevelById } from '../levels';
import { ProgressStore } from '../storage';
import type { LevelDefinition, SimulationOutcome, StarRating } from '../types';
import {
  FeedbackOverlay,
  LevelHeader,
  LevelSelectModal,
  PythonPanel,
  SplitLayout,
  Toolbar,
} from '../ui';
import { GameSession, type GameSessionState } from './GameSession';

function getProgressiveHint(level: LevelDefinition, attemptIndex: number): string {
  const pool = [level.hint, ...(level.progressiveHints ?? [])];
  return pool[attemptIndex % pool.length] ?? level.hint;
}

export function App() {
  const progressStore = useMemo(() => new ProgressStore(), []);
  const initialProgress = useMemo(() => progressStore.load(), [progressStore]);
  const initialLevel = useMemo(
    () =>
      (initialProgress.lastLevelId ? getLevelById(initialProgress.lastLevelId) : undefined) ??
      MVP_LEVELS[0]!,
    [initialProgress.lastLevelId],
  );

  const soundManager = useMemo(
    () => new SoundManager(initialProgress.muted),
    [initialProgress.muted],
  );

  const [isMuted, setIsMuted] = useState(initialProgress.muted);
  const [isPythonOpen, setIsPythonOpen] = useState(true);
  const [isLevelSelectOpen, setIsLevelSelectOpen] = useState(false);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [starsByLevel, setStarsByLevel] = useState<Record<string, StarRating>>(
    initialProgress.starsByLevel,
  );
  const [hintStepByLevel, setHintStepByLevel] = useState<Record<string, number>>({});
  const [failedCountByLevel, setFailedCountByLevel] = useState<Record<string, number>>({});
  const [sessionState, setSessionState] = useState<GameSessionState>({
    level: initialLevel,
    status: 'IDLE',
    speed: 'normal',
    blocksUsed: 0,
    pythonProjection: { lines: [], blockToLines: new Map() },
    activeLines: [],
    loopInfo: undefined,
    lastResult: null,
    errorMessage: null,
  });

  const blocklyContainerRef = useRef<HTMLDivElement | null>(null);
  const sceneContainerRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<GameSession | null>(null);

  useEffect(() => {
    const blocklyEl = blocklyContainerRef.current;
    const sceneEl = sceneContainerRef.current;
    if (!blocklyEl || !sceneEl) return;

    const handleOutcomeSound = (outcome: SimulationOutcome) => {
      if (outcome.status === 'SPOTTED_BY_DOG') {
        soundManager.playAlert();
      } else if (
        outcome.status === 'BUMP_OBSTACLE' ||
        outcome.status === 'NOTHING_TO_PICK' ||
        outcome.status === 'BAG_FULL' ||
        outcome.status === 'NOTHING_TO_DROP' ||
        outcome.status === 'WRONG_DROP_TARGET'
      ) {
        soundManager.playBump();
      } else if (outcome.status === 'FALL_WATER' || outcome.status === 'FALL_VOID') {
        soundManager.playSplash();
      } else if (outcome.status === 'COLLECTED' || outcome.status === 'DROPPED') {
        soundManager.playCollect();
      } else if (outcome.status === 'MEOWED') {
        soundManager.playMeow();
      } else if (outcome.action === 'JUMP') {
        soundManager.playJump();
      } else {
        soundManager.playStep();
      }
    };

    const savedWorkspace = progressStore.getWorkspace(initialLevel.id);

    const session = new GameSession({
      blocklyContainer: blocklyEl,
      sceneContainer: sceneEl,
      initialLevel,
      initialWorkspaceState: savedWorkspace,
      onOutcome: handleOutcomeSound,
      onBlockEdit: (levelId, workspaceJson) => {
        soundManager.playSnap();
        progressStore.saveWorkspace(levelId, workspaceJson);
      },
      onStateChange: (nextState) => {
        setSessionState(nextState);
        if (nextState.lastResult) {
          if (nextState.lastResult.passed) {
            soundManager.playVictory();
            const updated = progressStore.saveStars(
              nextState.lastResult.levelId,
              nextState.lastResult.stars,
            );
            setStarsByLevel(updated.starsByLevel);
            setFailedCountByLevel((prev) => ({
              ...prev,
              [nextState.lastResult!.levelId]: 0,
            }));
          } else {
            const levelId = nextState.lastResult.levelId;
            setFailedCountByLevel((prev) => {
              const nextCount = (prev[levelId] ?? 0) + 1;
              if (nextCount >= 2) {
                setActiveHint(getProgressiveHint(nextState.level, nextCount - 2));
              }
              return { ...prev, [levelId]: nextCount };
            });
          }
        }
      },
    });
    sessionRef.current = session;
    setSessionState(session.getState());

    return () => {
      session.dispose();
      sessionRef.current = null;
    };
  }, [initialLevel, progressStore, soundManager]);

  const handlePaneResize = useCallback(() => {
    sessionRef.current?.resize();
  }, []);

  const handleSelectLevel = (level: LevelDefinition) => {
    setActiveHint(null);
    progressStore.saveLastLevelId(level.id);
    const saved = progressStore.getWorkspace(level.id);
    sessionRef.current?.loadLevel(level, saved);
  };

  const handleRequestHint = () => {
    const level = sessionState.level;
    const step = hintStepByLevel[level.id] ?? 0;
    setActiveHint(getProgressiveHint(level, step));
    setHintStepByLevel((prev) => ({ ...prev, [level.id]: step + 1 }));
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      soundManager.setMuted(next);
      progressStore.saveMuted(next);
      return next;
    });
  };

  const currentIndex = MVP_LEVELS.findIndex((l) => l.id === sessionState.level.id);
  const nextLevel =
    currentIndex >= 0 && currentIndex + 1 < MVP_LEVELS.length
      ? MVP_LEVELS[currentIndex + 1]!
      : null;

  const autoHintAfterRetries =
    (failedCountByLevel[sessionState.level.id] ?? 0) >= 2 ? activeHint : null;

  return (
    <>
      <SplitLayout
        onPaneResize={handlePaneResize}
        header={
          <LevelHeader
            levelOrder={sessionState.level.order}
            missionCode={sessionState.level.missionCode}
            levelTitle={sessionState.level.title}
            levelSubtitle={sessionState.level.subtitle}
            blocksUsed={sessionState.blocksUsed}
            idealBlockCount={sessionState.level.pedagogy.idealBlockCount}
            onOpenLevelSelect={() => setIsLevelSelectOpen(true)}
            onRequestHint={handleRequestHint}
          />
        }
        toolbar={
          <Toolbar
            status={sessionState.status}
            speed={sessionState.speed}
            isMuted={isMuted}
            isPythonOpen={isPythonOpen}
            loopInfo={sessionState.loopInfo}
            onRun={() => {
              setActiveHint(null);
              void sessionRef.current?.run();
            }}
            onStep={() => {
              setActiveHint(null);
              void sessionRef.current?.step();
            }}
            onReset={() => {
              setActiveHint(null);
              sessionRef.current?.reset();
            }}
            onSpeedChange={(nextSpeed) => sessionRef.current?.setSpeed(nextSpeed)}
            onToggleMute={handleToggleMute}
            onTogglePython={() => setIsPythonOpen((prev) => !prev)}
          />
        }
        leftPane={<div ref={blocklyContainerRef} className="blockly-host" />}
        rightPane={
          <div className="scene3d-wrapper">
            <div ref={sceneContainerRef} className="scene3d-host" />
            <div className="scene3d-camera-controls" aria-label="Controles de câmera 3D">
              <button
                id="btn-cam-left"
                type="button"
                className="scene3d-cam-btn"
                onClick={() => sessionRef.current?.rotateCameraLeft()}
                title="Girar câmera 90° para a esquerda"
              >
                ↺ 90°
              </button>
              <button
                id="btn-cam-right"
                type="button"
                className="scene3d-cam-btn"
                onClick={() => sessionRef.current?.rotateCameraRight()}
                title="Girar câmera 90° para a direita"
              >
                ↻ 90°
              </button>
            </div>
            <FeedbackOverlay
              result={sessionState.lastResult}
              errorMessage={sessionState.errorMessage}
              activeHint={activeHint ?? autoHintAfterRetries}
              hasNextLevel={nextLevel !== null}
              onRetry={() => sessionRef.current?.reset()}
              onNextLevel={() => {
                if (nextLevel) handleSelectLevel(nextLevel);
              }}
              onDismissHint={() => setActiveHint(null)}
            />
          </div>
        }
        pythonPanel={
          <PythonPanel
            lines={sessionState.pythonProjection.lines}
            activeLines={sessionState.activeLines}
            isOpen={isPythonOpen}
            onToggle={() => setIsPythonOpen((prev) => !prev)}
            onHoverBlock={(blockId) => {
              sessionRef.current?.hoverBlockFromPython(blockId);
            }}
          />
        }
      />

      <LevelSelectModal
        isOpen={isLevelSelectOpen}
        levels={MVP_LEVELS}
        currentLevelId={sessionState.level.id}
        starsByLevel={starsByLevel}
        onSelectLevel={handleSelectLevel}
        onClose={() => setIsLevelSelectOpen(false)}
      />
    </>
  );
}
