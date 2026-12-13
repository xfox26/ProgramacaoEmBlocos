import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundManager } from '../audio';
import { ALL_LEVELS, getLevelById } from '../levels';
import { ProgressStore } from '../storage';
import type {
  CameraElevationPreset,
  CatMood,
  CodingMode,
  GraphicsQuality,
  LevelDefinition,
  SimulationOutcome,
  StarRating,
} from '../types';
import {
  CatMascotWidget,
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
import type { SceneAudioEvent } from '../world3d';
import { GameSession, type GameSessionState } from './GameSession';

function getProgressiveHint(level: LevelDefinition, attemptIndex: number): string {
  const pool = [level.hint, ...(level.progressiveHints ?? [])];
  return pool[attemptIndex % pool.length] ?? level.hint;
}

const ELEVATION_LABELS: Record<CameraElevationPreset, string> = {
  normal: '📐 Normal',
  high: '🦅 Alto',
  top: '🗺️ Topo',
};

export function App() {
  const progressStore = useMemo(() => new ProgressStore(), []);
  const initialProgress = useMemo(() => progressStore.load(), [progressStore]);
  const initialLevel = useMemo(
    () =>
      (initialProgress.lastLevelId ? getLevelById(initialProgress.lastLevelId) : undefined) ??
      ALL_LEVELS[0]!,
    [initialProgress.lastLevelId],
  );

  const soundManagerRef = useRef<SoundManager | null>(null);

  const [sfxEnabled, setSfxEnabled] = useState(initialProgress.sfxEnabled);
  const [musicEnabled, setMusicEnabled] = useState(initialProgress.musicEnabled);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(
    initialProgress.graphicsQuality,
  );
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
    speed: initialProgress.executionSpeed,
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
    cameraElevation: 'normal',
    graphicsQuality: initialProgress.graphicsQuality,
    catYawDeg: ((initialLevel.world.start.yawDeg % 360) + 360) % 360,
    hoveredBlockId: null,
  });

  const blocklyContainerRef = useRef<HTMLDivElement | null>(null);
  const sceneContainerRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<GameSession | null>(null);

  // Sincroniza bioma e estado de execução com o motor de música/áudio adaptativo
  useEffect(() => {
    soundManagerRef.current?.setTheme(sessionState.level.theme);
  }, [sessionState.level.theme]);

  useEffect(() => {
    soundManagerRef.current?.setExecutionState(sessionState.status, sessionState.speed);
  }, [sessionState.status, sessionState.speed]);

  useEffect(() => {
    const blocklyEl = blocklyContainerRef.current;
    const sceneEl = sceneContainerRef.current;
    if (!blocklyEl || !sceneEl) return;

    const latestStored = progressStore.load();
    const soundManager = new SoundManager({
      sfxEnabled: latestStored.sfxEnabled,
      musicEnabled: latestStored.musicEnabled,
      autoUnlock: true,
    });
    soundManager.setTheme(initialLevel.theme);
    soundManager.setExecutionState('IDLE', latestStored.executionSpeed);
    soundManagerRef.current = soundManager;

    const handleSceneAudioEvent = (event: SceneAudioEvent) => {
      switch (event.type) {
        case 'footstep':
          soundManager.playStep(event.surface);
          break;
        case 'jump_takeoff':
          soundManager.playJump();
          break;
        case 'jump_land':
          soundManager.playLand(event.surface);
          break;
        case 'bump':
          soundManager.playBump();
          break;
        case 'splash':
          soundManager.playSplash();
          soundManager.playMeow('oops');
          break;
        case 'void_fall':
          soundManager.playVoidFall();
          break;
        case 'spotted':
          soundManager.playAlert('bark');
          break;
        case 'meow':
          soundManager.playMeow('call');
          break;
        case 'push':
          soundManager.playPushPull();
          break;
        case 'gate_open':
          soundManager.playGateOpen();
          break;
        case 'collect':
          if (event.count > 1) {
            soundManager.playCollectBurst(event.count, event.visual);
          } else {
            soundManager.playCollect(event.visual);
          }
          break;
        case 'drop':
          soundManager.playCollect('drop');
          break;
        case 'victory_start':
          soundManager.playVictory(3, sessionRef.current?.getState().codingMode === 'python_hardcore');
          break;
      }
    };

    const handleOutcomeSound = (outcome: SimulationOutcome) => {
      // Ações com impacto sincronizado por frame são disparadas em handleSceneAudioEvent;
      // aqui tratamos ações imediatas e feedback de ações sem impacto dedicado.
      if (outcome.action === 'TURN_LEFT') {
        soundManager.playTurn('left');
      } else if (outcome.action === 'TURN_RIGHT') {
        soundManager.playTurn('right');
      } else if (outcome.action === 'HIDE' && outcome.status === 'HIDING') {
        soundManager.playHide();
      } else if (outcome.action === 'WAIT') {
        soundManager.playWait();
      } else if (
        outcome.status === 'NOTHING_TO_PICK' ||
        outcome.status === 'BAG_FULL' ||
        outcome.status === 'NOTHING_TO_DROP' ||
        outcome.status === 'WRONG_DROP_TARGET'
      ) {
        soundManager.playMeow('curious');
      } else if (outcome.status === 'MEOWED' && outcome.worldSnapshot?.guardDogs.some((d) => d.distracted)) {
        // Resposta curiosa do cãozinho distraído após o miado
        setTimeout(() => soundManager.playAlert('distracted'), 220);
      }
    };

    const savedWorkspace = progressStore.getWorkspace(initialLevel.id);
    const savedPython = progressStore.getPythonCode(initialLevel.id);

    const session = new GameSession({
      blocklyContainer: blocklyEl,
      sceneContainer: sceneEl,
      initialLevel,
      initialCodingMode: latestStored.codingMode,
      initialToolboxGrouped: latestStored.toolboxGrouped,
      initialGraphicsQuality: latestStored.graphicsQuality,
      initialSpeed: latestStored.executionSpeed,
      initialWorkspaceState: savedWorkspace,
      initialPythonSource: savedPython,
      onOutcome: handleOutcomeSound,
      onSceneAudioEvent: handleSceneAudioEvent,
      onBlockEdit: (levelId, workspaceJson, playSnap) => {
        if (playSnap) {
          soundManager.playBlockEvent('snap');
        }
        progressStore.saveWorkspace(levelId, workspaceJson);
      },
      onPythonEdit: (levelId, code) => {
        progressStore.savePythonCode(levelId, code);
      },
      onComplete: (result, completedLevel, completedMode) => {
        if (result.passed) {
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
          soundManager.playSoftFail();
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
      soundManager.dispose();
      if (soundManagerRef.current === soundManager) {
        soundManagerRef.current = null;
      }
    };
  }, [initialLevel, progressStore]);

  // Se ocorrer erro de sintaxe Python no mobile, mantém foco no editor para corrigir a linha
  useEffect(() => {
    if (sessionState.codingMode === 'python_hardcore' && sessionState.pythonErrorLine !== null) {
      soundManagerRef.current?.playSoftFail();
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
    soundManagerRef.current?.playUiClick('run');
    soundManagerRef.current?.resetCombo();
    setActiveHint(null);
    setMobileTab('stage');
    void sessionRef.current?.run();
  }, []);

  const handleStep = useCallback(() => {
    soundManagerRef.current?.playUiClick('default');
    if (sessionRef.current?.getState().status !== 'STEP_PAUSED') {
      soundManagerRef.current?.resetCombo();
    }
    setActiveHint(null);
    setMobileTab('stage');
    void sessionRef.current?.step();
  }, []);

  const handleReset = useCallback(() => {
    soundManagerRef.current?.playUiClick('reset');
    soundManagerRef.current?.resetCombo();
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
    soundManagerRef.current?.playUiClick('tab');
    soundManagerRef.current?.resetCombo();
    setActiveHint(null);
    setMobileTab('blocks');
    progressStore.saveLastLevelId(level.id);
    const saved = progressStore.getWorkspace(level.id);
    const savedPython = progressStore.getPythonCode(level.id);
    sessionRef.current?.loadLevel(level, saved, savedPython);
  };

  const handleToggleCodingMode = () => {
    soundManagerRef.current?.playUiClick('hardcore');
    const nextMode: CodingMode =
      sessionState.codingMode === 'python_hardcore' ? 'blocks' : 'python_hardcore';
    setActiveHint(null);
    setMobileTab('blocks');
    progressStore.saveCodingMode(nextMode);
    const savedPython = progressStore.getPythonCode(sessionState.level.id) ?? '';
    sessionRef.current?.setCodingMode(nextMode, savedPython);
  };

  const handleSetToolboxGrouped = (grouped: boolean) => {
    soundManagerRef.current?.playUiClick('tab');
    progressStore.saveToolboxGrouped(grouped);
    sessionRef.current?.setToolboxGrouped(grouped);
  };

  const handleRequestHint = () => {
    soundManagerRef.current?.playUiClick('hint');
    const level = sessionState.level;
    const step = hintStepByLevel[level.id] ?? 0;
    setActiveHint(getProgressiveHint(level, step));
    setMobileTab('stage');
    setHintStepByLevel((prev) => ({ ...prev, [level.id]: step + 1 }));
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    soundManagerRef.current?.setSfxEnabled(next);
    progressStore.saveSfxEnabled(next);
    setSfxEnabled(next);
    if (next) {
      soundManagerRef.current?.playUiClick('default');
    }
  };

  const handleToggleMusic = () => {
    const next = !musicEnabled;
    soundManagerRef.current?.setMusicEnabled(next);
    progressStore.saveMusicEnabled(next);
    setMusicEnabled(next);
    if (sfxEnabled) {
      soundManagerRef.current?.playUiClick('default');
    }
  };

  const handleToggleQuality = () => {
    soundManagerRef.current?.playUiClick('default');
    const next: GraphicsQuality = graphicsQuality === 'high' ? 'low' : 'high';
    progressStore.saveGraphicsQuality(next);
    sessionRef.current?.setGraphicsQuality(next);
    setGraphicsQuality(next);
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
  const isMuted = !sfxEnabled && !musicEnabled;

  return (
    <>
      <SplitLayout
        theme={sessionState.level.theme}
        codingMode={sessionState.codingMode}
        executionStatus={sessionState.status}
        onPaneResize={handlePaneResize}
        isPythonOpen={isPythonOpen}
        mobileTab={mobileTab}
        onMobileTabChange={(tab) => {
          soundManagerRef.current?.playUiClick('tab');
          setMobileTab(tab);
        }}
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
            onOpenLevelSelect={() => {
              soundManagerRef.current?.playUiClick('tab');
              setIsLevelSelectOpen(true);
            }}
            onRequestHint={handleRequestHint}
            onUiClick={() => soundManagerRef.current?.playUiClick('default')}
          />
        }
        toolbar={
          <Toolbar
            status={sessionState.status}
            codingMode={sessionState.codingMode}
            speed={sessionState.speed}
            blocksUsed={sessionState.blocksUsed}
            isMuted={isMuted}
            sfxEnabled={sfxEnabled}
            musicEnabled={musicEnabled}
            graphicsQuality={graphicsQuality}
            isPythonOpen={isPythonOpen}
            loopInfo={sessionState.loopInfo}
            onRun={handleRun}
            onStep={handleStep}
            onReset={handleReset}
            onClearBlocks={() => {
              soundManagerRef.current?.playBlockEvent('delete');
              setActiveHint(null);
              sessionRef.current?.clearWorkspace();
            }}
            onSpeedChange={(nextSpeed) => {
              soundManagerRef.current?.playUiClick('default');
              progressStore.saveExecutionSpeed(nextSpeed);
              sessionRef.current?.setSpeed(nextSpeed);
            }}
            onToggleMute={handleToggleSfx}
            onToggleSfx={handleToggleSfx}
            onToggleMusic={handleToggleMusic}
            onToggleQuality={handleToggleQuality}
            onTogglePython={() => {
              soundManagerRef.current?.playUiClick('default');
              setIsPythonOpen((prev) => !prev);
            }}
            onToggleCodingMode={handleToggleCodingMode}
            onUiClick={() => soundManagerRef.current?.playUiClick('default')}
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
                  onClick={() => {
                    soundManagerRef.current?.playUiClick('camera');
                    sessionRef.current?.toggleCameraViewMode();
                  }}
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
                    onClick={() => {
                      soundManagerRef.current?.playUiClick('camera');
                      sessionRef.current?.rotateCameraLeft();
                    }}
                    title="Girar câmera 90° para a esquerda"
                  >
                    ↺ 90°
                  </button>
                  <button
                    id="btn-cam-elevation"
                    type="button"
                    className={`scene3d-cam-btn ${
                      sessionState.cameraElevation !== 'normal' ? 'scene3d-cam-btn-active' : ''
                    }`}
                    onClick={() => {
                      soundManagerRef.current?.playUiClick('camera');
                      sessionRef.current?.cycleCameraElevation();
                    }}
                    title="Mudar altura da câmera (Normal / Alto / Topo) para ver por cima das árvores"
                  >
                    {ELEVATION_LABELS[sessionState.cameraElevation]}
                  </button>
                  <button
                    id="btn-cam-reset"
                    type="button"
                    className="scene3d-cam-btn"
                    onClick={() => {
                      soundManagerRef.current?.playUiClick('camera');
                      sessionRef.current?.resetCameraOrbit();
                    }}
                    title="Voltar câmera para o ângulo e altura iniciais (ou arraste no 3D para girar livremente!)"
                    aria-label="Resetar câmera"
                  >
                    ⟳
                  </button>
                  <button
                    id="btn-cam-right"
                    type="button"
                    className="scene3d-cam-btn"
                    onClick={() => {
                      soundManagerRef.current?.playUiClick('camera');
                      sessionRef.current?.rotateCameraRight();
                    }}
                    title="Girar câmera 90° para a direita"
                  >
                    ↻ 90°
                  </button>
                </>
              )}
            </div>
            <CatMascotWidget
              mood={(() => {
                if (sessionState.lastResult?.passed) return 'happy';
                if (activeHint) return 'hint';
                if (sessionState.errorMessage) {
                  const msg = sessionState.errorMessage.toLowerCase();
                  if (msg.includes('poça') || msg.includes('água') || msg.includes('cão')) {
                    return 'scared';
                  }
                  return 'dizzy';
                }
                if (sessionState.status === 'RUNNING') return 'determined';
                if (sessionState.status === 'STEP_PAUSED' || sessionState.status === 'FAILED') {
                  return 'curious';
                }
                return 'neutral';
              })() as CatMood}
              isHardcore={isHardcore}
              speechText={
                activeHint ??
                (sessionState.lastResult?.passed
                  ? sessionState.lastResult.stars === 3
                    ? 'Miau!! 3 estrelas! Você mandou super bem! ✨'
                    : 'Conseguimos chegar na caminha! Que tal tentar 3★?'
                  : null)
              }
              speechTone={
                sessionState.lastResult?.passed
                  ? 'cheer'
                  : activeHint
                    ? 'hint'
                    : 'cheer'
              }
              onClickMascot={() => {
                soundManagerRef.current?.playMeow('call');
                if (!activeHint) {
                  handleRequestHint();
                } else {
                  setActiveHint(null);
                }
              }}
              onDismissSpeech={() => setActiveHint(null)}
            />
            <FeedbackOverlay
              result={sessionState.lastResult}
              codingMode={sessionState.codingMode}
              errorMessage={sessionState.errorMessage}
              activeHint={null}
              hasNextLevel={nextLevel !== null}
              onStarReveal={(starIndex) => {
                if (starIndex === 1 || starIndex === 2 || starIndex === 3) {
                  soundManagerRef.current?.playStarReveal(starIndex);
                }
              }}
              onRequestHint={handleRequestHint}
              onRetry={() => {
                soundManagerRef.current?.playUiClick('reset');
                sessionRef.current?.reset();
              }}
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
              hoveredBlockId={sessionState.hoveredBlockId}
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
        theme={sessionState.level.theme}
        starsByLevel={starsByLevel}
        hardcoreStarsByLevel={hardcoreStarsByLevel}
        onSelectLevel={handleSelectLevel}
        onToggleCodingMode={handleToggleCodingMode}
        onUiClick={() => soundManagerRef.current?.playUiClick('tab')}
        onClose={() => setIsLevelSelectOpen(false)}
      />
    </>
  );
}
