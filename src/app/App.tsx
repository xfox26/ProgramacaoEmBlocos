import { useCallback, useEffect, useRef, useState } from 'react';
import type { GridLevelDefinition } from '../types';
import { LevelHeader, PythonPanel, SplitLayout, Toolbar } from '../ui';
import { GameSession, type GameSessionState } from './GameSession';

const DEMO_LEVEL: GridLevelDefinition = {
  id: 'demo-preview',
  order: 1,
  title: 'Gatinho Aventureiro 3D',
  subtitle: 'Guie o gatinho pelos peixinhos até a caminha aconchegante!',
  hint: 'Use Pular para passar por cima da poça e Pegar quando estiver sobre o peixinho.',
  movementMode: 'grid',
  theme: 'meadow',
  pedagogy: {
    concept: 'preview',
    allowedBlocks: ['andar', 'virar_esquerda', 'virar_direita', 'pular', 'pegar', 'repita'],
    idealBlockCount: 5,
    requireAllCollectibles: true,
  },
  world: {
    tileSize: 1,
    elevationStep: 0.5,
    legend: {
      W: { type: 'water', visual: 'water' },
      G: { type: 'ground', height: 0, visual: 'grass' },
      H: { type: 'ground', height: 1, visual: 'grass' },
      P: { type: 'low_obstacle', height: 0, visual: 'puddle', jumpable: true },
      T: { type: 'obstacle', height: 0, visual: 'tree' },
      R: { type: 'obstacle', height: 0, visual: 'rock' },
    },
    map: ['WWWWWWW', 'WTGGGTW', 'WGGPGHW', 'WGRGGHW', 'WWWWWWW'],
    start: { x: 1, z: 2, yawDeg: 90 },
    goal: { x: 5, z: 2 },
    collectibles: [{ id: 'fish-1', x: 4, z: 2, visual: 'fish' }],
  },
  camera: {
    offset: [0, 7.5, 7.5],
    lookAtOffset: [0, 0, 0],
  },
};

export function App() {
  const [isMuted, setIsMuted] = useState(false);
  const [isPythonOpen, setIsPythonOpen] = useState(true);
  const [sessionState, setSessionState] = useState<GameSessionState>({
    level: DEMO_LEVEL,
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
      initialLevel: DEMO_LEVEL,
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
  }, []);

  const handlePaneResize = useCallback(() => {
    sessionRef.current?.resize();
  }, []);

  const statusBannerText =
    sessionState.errorMessage ??
    (sessionState.lastResult
      ? sessionState.lastResult.passed
        ? `🎉 Parabéns! Você concluiu com ${sessionState.lastResult.stars} estrelas!`
        : sessionState.lastResult.failureReason ?? 'Tente ajustar os blocos e rodar novamente!'
      : null);

  return (
    <SplitLayout
      onPaneResize={handlePaneResize}
      header={
        <LevelHeader
          levelOrder={sessionState.level.order}
          levelTitle={sessionState.level.title}
          levelSubtitle={sessionState.level.subtitle}
          blocksUsed={sessionState.blocksUsed}
          idealBlockCount={sessionState.level.pedagogy.idealBlockCount}
          onOpenLevelSelect={() => undefined}
          onRequestHint={() => undefined}
        />
      }
      toolbar={
        <Toolbar
          status={sessionState.status}
          speed={sessionState.speed}
          isMuted={isMuted}
          isPythonOpen={isPythonOpen}
          loopInfo={sessionState.loopInfo}
          onRun={() => void sessionRef.current?.run()}
          onStep={() => void sessionRef.current?.step()}
          onReset={() => sessionRef.current?.reset()}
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
          {statusBannerText ? (
            <div className="scene3d-status-banner" role="status" aria-live="polite">
              {statusBannerText}
            </div>
          ) : null}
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
  );
}
