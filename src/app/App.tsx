import { useCallback, useEffect, useRef, useState } from 'react';
import { MVP_LEVELS } from '../levels';
import type { LevelDefinition, StarRating } from '../types';
import {
  FeedbackOverlay,
  LevelHeader,
  LevelSelectModal,
  PythonPanel,
  SplitLayout,
  Toolbar,
} from '../ui';
import { GameSession, type GameSessionState } from './GameSession';

const INITIAL_LEVEL = MVP_LEVELS[0]!;

export function App() {
  const [isMuted, setIsMuted] = useState(false);
  const [isPythonOpen, setIsPythonOpen] = useState(true);
  const [isLevelSelectOpen, setIsLevelSelectOpen] = useState(false);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [starsByLevel, setStarsByLevel] = useState<Record<string, StarRating>>({});
  const [sessionState, setSessionState] = useState<GameSessionState>({
    level: INITIAL_LEVEL,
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

    const session = new GameSession({
      blocklyContainer: blocklyEl,
      sceneContainer: sceneEl,
      initialLevel: INITIAL_LEVEL,
      onStateChange: (nextState) => {
        setSessionState(nextState);
        if (nextState.lastResult?.passed) {
          const levelId = nextState.lastResult.levelId;
          const earned = nextState.lastResult.stars;
          setStarsByLevel((prev) => ({
            ...prev,
            [levelId]: Math.max(prev[levelId] ?? 0, earned) as StarRating,
          }));
        }
      },
    });
    sessionRef.current = session;
    setSessionState(session.getState());

    return () => {
      session.dispose();
      sessionRef.current = null;
    };
  }, []);

  const handlePaneResize = useCallback(() => {
    sessionRef.current?.resize();
  }, []);

  const handleSelectLevel = (level: LevelDefinition) => {
    setActiveHint(null);
    sessionRef.current?.loadLevel(level);
  };

  const currentIndex = MVP_LEVELS.findIndex((l) => l.id === sessionState.level.id);
  const nextLevel =
    currentIndex >= 0 && currentIndex + 1 < MVP_LEVELS.length
      ? MVP_LEVELS[currentIndex + 1]!
      : null;

  return (
    <>
      <SplitLayout
        onPaneResize={handlePaneResize}
        header={
          <LevelHeader
            levelOrder={sessionState.level.order}
            levelTitle={sessionState.level.title}
            levelSubtitle={sessionState.level.subtitle}
            blocksUsed={sessionState.blocksUsed}
            idealBlockCount={sessionState.level.pedagogy.idealBlockCount}
            onOpenLevelSelect={() => setIsLevelSelectOpen(true)}
            onRequestHint={() => setActiveHint(sessionState.level.hint)}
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
            onToggleMute={() => setIsMuted((prev) => !prev)}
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
              activeHint={activeHint}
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
