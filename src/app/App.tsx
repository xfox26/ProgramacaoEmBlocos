import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundManager } from '../audio';
import { ALL_LEVELS, getLevelById } from '../levels';
import { ProgressStore } from '../storage';
import type { CodingMode, LevelDefinition, SimulationOutcome, StarRating } from '../types';
import {
  FeedbackOverlay,
  LevelHeader,
  LevelSelectModal,
  PythonEditorPane,
  PythonPanel,
  SplitLayout,
  StageHud,
  Toolbar,
  type MobilePaneTab,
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
      ALL_LEVELS[0]!,
    [initialProgress.lastLevelId],
  );

  const soundManager = useMemo(
    () => new SoundManager(initialProgress.muted),
    [initialProgress.muted],
  );

  const [isMuted, setIsMuted] = useState(initialProgress.muted);
  const [isPythonOpen, setIsPythonOpen] = useState(true);
  const [mobileTab, setMobileTab] = useState<MobilePaneTab>('blocks');
  const [isLevelSelectOpen, setIsLevelSelectOpen] = useState(false);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [starsByLevel, setStarsByLevel] = useState<Record<string, StarRating>>(
    initialProgress.starsByLevel,
  );
  const [hardcoreStarsByLevel, setHardcoreStarsByLevel] = useState<Record<string, StarRating>>(
    initialProgress.hardcoreStarsByLevel,
  );
  const [hintStepByLevel, setHintStepByLevel] = useState<Record<string, number>>({});
  const failedCountRef = useRef<Record<string, number>>({});
  const [sessionState, setSessionState] = useState<GameSessionState>({
    level: initialLevel,
    codingMode: initialProgress.codingMode,
    toolboxGrouped: initialProgress.toolboxGrouped,
    pythonSource: initialProgress.pythonCodeByLevel[initialLevel.id] ?? '',
    pythonErrorLine: null,
    status: 'IDLE',
    speed: 'normal',
    blocksUsed: 0,
    pythonProjection: { lines: [], blockToLines: new Map() },
    activeLines: [],
    loopInfo: undefined,
    lastResult: null,
    errorMessage: null,
    collectedCount: 0,
    totalCollectibles: initialLevel.world.collectibles.length,
    deliveredCount: 0,
    totalDropZones:
      initialLevel.movementMode === 'grid' ? (initialLevel.world.dropZones?.length ?? 0) : 0,
    carriedItem: null,
    turnCount: 0,
    hasGuardDogs:
      initialLevel.movementMode === 'grid' ? (initialLevel.world.guardDogs?.length ?? 0) > 0 : false,
    cameraViewMode:
      initialLevel.movementMode === 'free360'
        ? (initialLevel.cameraMode ?? 'third_person')
        : 'isometric',
    catYawDeg: ((initialLevel.world.start.yawDeg % 360) + 360) % 360,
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
    const savedPython = progressStore.getPythonCode(initialLevel.id);

    const session = new GameSession({
      blocklyContainer: blocklyEl,
      sceneContainer: sceneEl,
      initialLevel,
      initialCodingMode: initialProgress.codingMode,
      initialToolboxGrouped: initialProgress.toolboxGrouped,
      initialWorkspaceState: savedWorkspace,
      initialPythonSource: savedPython,
      onOutcome: handleOutcomeSound,
      onBlockEdit: (levelId, workspaceJson, playSnap) => {
        if (playSnap) {
          soundManager.playSnap();
        }
        progressStore.saveWorkspace(levelId, workspaceJson);
      },
      onPythonEdit: (levelId, code) => {
        progressStore.savePythonCode(levelId, code);
      },
      onComplete: (result, completedLevel, completedMode) => {
        if (result.passed) {
          soundManager.playVictory();
          if (completedMode === 'python_hardcore') {
            const updated = progressStore.saveHardcoreStars(result.levelId, result.stars);
            setHardcoreStarsByLevel(updated.hardcoreStarsByLevel);
          } else {
            const updated = progressStore.saveStars(result.levelId, result.stars);
            setStarsByLevel(updated.starsByLevel);
          }
          failedCountRef.current[result.levelId] = 0;
          setActiveHint(null);
        } else {
          const nextCount = (failedCountRef.current[result.levelId] ?? 0) + 1;
          failedCountRef.current[result.levelId] = nextCount;
          if (nextCount >= 2) {
            setActiveHint(getProgressiveHint(completedLevel, nextCount - 2));
          }
        }
      },
      onStateChange: (nextState) => {
        setSessionState(nextState);
      },
    });
    sessionRef.current = session;
    setSessionState(session.getState());

    return () => {
      session.dispose();
      sessionRef.current = null;
    };
  }, [
    initialLevel,
    initialProgress.codingMode,
    initialProgress.toolboxGrouped,
    progressStore,
    soundManager,
  ]);

  // Se ocorrer erro de sintaxe Python no mobile, mantém foco no editor para corrigir a linha
  useEffect(() => {
    if (sessionState.codingMode === 'python_hardcore' && sessionState.pythonErrorLine !== null) {
      setMobileTab('blocks');
    }
  }, [sessionState.codingMode, sessionState.pythonErrorLine]);

  // Redimensiona Blockly ao voltar do Modo Hardcore para o Modo Blocos
  useEffect(() => {
    if (sessionState.codingMode === 'blocks') {
      requestAnimationFrame(() => sessionRef.current?.resize());
    }
  }, [sessionState.codingMode]);

  const handlePaneResize = useCallback(() => {
    sessionRef.current?.resize();
  }, []);

  const handleRun = useCallback(() => {
    setActiveHint(null);
    setMobileTab('stage');
    void sessionRef.current?.run();
  }, []);

  const handleStep = useCallback(() => {
    setActiveHint(null);
    setMobileTab('stage');
    void sessionRef.current?.step();
  }, []);

  const handleReset = useCallback(() => {
    setActiveHint(null);
    sessionRef.current?.reset();
  }, []);

  // Atalhos de teclado globais: Ctrl/Cmd+Enter executa, Esc reseta (L-07)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isLevelSelectOpen) return;
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        handleRun();
      } else if (event.key === 'Escape' && sessionState.status !== 'IDLE') {
        event.preventDefault();
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLevelSelectOpen, sessionState.status, handleRun, handleReset]);

  const handleSelectLevel = (level: LevelDefinition) => {
    setActiveHint(null);
    setMobileTab('blocks');
    progressStore.saveLastLevelId(level.id);
    const saved = progressStore.getWorkspace(level.id);
    const savedPython = progressStore.getPythonCode(level.id);
    sessionRef.current?.loadLevel(level, saved, savedPython);
  };

  const handleToggleCodingMode = () => {
    const nextMode: CodingMode =
      sessionState.codingMode === 'python_hardcore' ? 'blocks' : 'python_hardcore';
    setActiveHint(null);
    setMobileTab('blocks');
    progressStore.saveCodingMode(nextMode);
    const savedPython = progressStore.getPythonCode(sessionState.level.id) ?? '';
    sessionRef.current?.setCodingMode(nextMode, savedPython);
  };

  const handleSetToolboxGrouped = (grouped: boolean) => {
    progressStore.saveToolboxGrouped(grouped);
    sessionRef.current?.setToolboxGrouped(grouped);
  };

  const handleRequestHint = () => {
    const level = sessionState.level;
    const step = hintStepByLevel[level.id] ?? 0;
    setActiveHint(getProgressiveHint(level, step));
    setMobileTab('stage');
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

  const currentIndex = ALL_LEVELS.findIndex((l) => l.id === sessionState.level.id);
  const nextLevel =
    currentIndex >= 0 && currentIndex + 1 < ALL_LEVELS.length
      ? ALL_LEVELS[currentIndex + 1]!
      : null;
  const isFree360 = sessionState.level.movementMode === 'free360';
  const isHardcore = sessionState.codingMode === 'python_hardcore';
  const isExecutionBusy =
    sessionState.status === 'RUNNING' || sessionState.status === 'STEP_PAUSED';

  return (
    <>
      <SplitLayout
        onPaneResize={handlePaneResize}
        isPythonOpen={isPythonOpen}
        mobileTab={mobileTab}
        onMobileTabChange={setMobileTab}
        leftTabLabel={isHardcore ? 'Código' : 'Blocos'}
        leftTabIcon={isHardcore ? '🔥' : '🧩'}
        header={
          <LevelHeader
            levelOrder={sessionState.level.order}
            missionCode={sessionState.level.missionCode}
            codingMode={sessionState.codingMode}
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
            codingMode={sessionState.codingMode}
            speed={sessionState.speed}
            blocksUsed={sessionState.blocksUsed}
            isMuted={isMuted}
            isPythonOpen={isPythonOpen}
            loopInfo={sessionState.loopInfo}
            onRun={handleRun}
            onStep={handleStep}
            onReset={handleReset}
            onClearBlocks={() => {
              setActiveHint(null);
              sessionRef.current?.clearWorkspace();
            }}
            onSpeedChange={(nextSpeed) => sessionRef.current?.setSpeed(nextSpeed)}
            onToggleMute={handleToggleMute}
            onTogglePython={() => setIsPythonOpen((prev) => !prev)}
            onToggleCodingMode={handleToggleCodingMode}
          />
        }
        leftPane={
          <>
            <div
              className="blockly-pane-shell"
              style={isHardcore ? { display: 'none' } : undefined}
            >
              <div
                className="blockly-toolbox-bar"
                role="group"
                aria-label="Modo de exibição dos blocos"
              >
                <span className="blockly-toolbox-bar-label">Blocos:</span>
                <div className="blockly-group-toggle">
                  <button
                    id="btn-toolbox-ungrouped"
                    type="button"
                    className={`blockly-group-btn ${
                      !sessionState.toolboxGrouped ? 'blockly-group-btn-active' : ''
                    }`}
                    aria-pressed={!sessionState.toolboxGrouped}
                    disabled={isExecutionBusy}
                    onClick={() => handleSetToolboxGrouped(false)}
                    title="Mostrar todos os blocos liberados em uma lista direta"
                  >
                    <span aria-hidden="true">☰</span>
                    <span>Sem agrupar</span>
                  </button>
                  <button
                    id="btn-toolbox-grouped"
                    type="button"
                    className={`blockly-group-btn ${
                      sessionState.toolboxGrouped ? 'blockly-group-btn-active' : ''
                    }`}
                    aria-pressed={sessionState.toolboxGrouped}
                    disabled={isExecutionBusy}
                    onClick={() => handleSetToolboxGrouped(true)}
                    title="Agrupar blocos por categoria (Movimento, Ações, Controle...)"
                  >
                    <span aria-hidden="true">🗂️</span>
                    <span>Agrupar</span>
                  </button>
                </div>
              </div>
              <div ref={blocklyContainerRef} className="blockly-host" />
            </div>
            {isHardcore ? (
              <PythonEditorPane
                level={sessionState.level}
                code={sessionState.pythonSource}
                status={sessionState.status}
                activeLines={sessionState.activeLines}
                errorLine={sessionState.pythonErrorLine}
                errorMessage={sessionState.errorMessage}
                onChange={(nextCode) => sessionRef.current?.setPythonSource(nextCode)}
              />
            ) : null}
          </>
        }
        rightPane={
          <div className="scene3d-wrapper">
            <div ref={sceneContainerRef} className="scene3d-host" />
            <StageHud
              status={sessionState.status}
              movementMode={sessionState.level.movementMode}
              catYawDeg={sessionState.catYawDeg}
              collectedCount={sessionState.collectedCount}
              totalCollectibles={sessionState.totalCollectibles}
              deliveredCount={sessionState.deliveredCount}
              totalDropZones={sessionState.totalDropZones}
              carriedItem={sessionState.carriedItem}
              turnCount={sessionState.turnCount}
              hasGuardDogs={sessionState.hasGuardDogs}
            />
            <div className="scene3d-camera-controls" aria-label="Controles de câmera 3D">
              {isFree360 ? (
                <button
                  id="btn-cam-view-mode"
                  type="button"
                  className={`scene3d-cam-btn ${
                    sessionState.cameraViewMode === 'top_down' ? 'scene3d-cam-btn-active' : ''
                  }`}
                  onClick={() => sessionRef.current?.toggleCameraViewMode()}
                  title={
                    sessionState.cameraViewMode === 'top_down'
                      ? 'Voltar para câmera em 3ª pessoa atrás do gatinho'
                      : 'Espiar o mapa de cima para conferir passos e ângulos'
                  }
                >
                  {sessionState.cameraViewMode === 'top_down'
                    ? '🎥 3ª Pessoa'
                    : '🗺️ Vista de Cima'}
                </button>
              ) : (
                <>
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
                    id="btn-cam-reset"
                    type="button"
                    className="scene3d-cam-btn"
                    onClick={() => sessionRef.current?.resetCameraOrbit()}
                    title="Voltar câmera para o ângulo inicial"
                    aria-label="Resetar câmera"
                  >
                    ⟳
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
                </>
              )}
            </div>
            <FeedbackOverlay
              result={sessionState.lastResult}
              codingMode={sessionState.codingMode}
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
          isHardcore ? undefined : (
            <PythonPanel
              lines={sessionState.pythonProjection.lines}
              activeLines={sessionState.activeLines}
              isOpen={isPythonOpen || mobileTab === 'python'}
              onToggle={() => setIsPythonOpen((prev) => !prev)}
              onHoverBlock={(blockId) => {
                sessionRef.current?.hoverBlockFromPython(blockId);
              }}
            />
          )
        }
      />

      <LevelSelectModal
        isOpen={isLevelSelectOpen}
        levels={ALL_LEVELS}
        currentLevelId={sessionState.level.id}
        codingMode={sessionState.codingMode}
        starsByLevel={starsByLevel}
        hardcoreStarsByLevel={hardcoreStarsByLevel}
        onSelectLevel={handleSelectLevel}
        onToggleCodingMode={handleToggleCodingMode}
        onClose={() => setIsLevelSelectOpen(false)}
      />
    </>
  );
}
