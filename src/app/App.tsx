import { useCallback, useEffect, useRef, useState } from 'react';
import { BlocklyController } from '../blockly';
import type {
  ExecutionSpeed,
  ExecutionStatus,
  GridLevelDefinition,
  LoopIterationInfo,
  PythonProjection,
} from '../types';
import { LevelHeader, PythonPanel, SplitLayout, Toolbar } from '../ui';
import { Scene3DController } from '../world3d';

const EMPTY_PROJECTION: PythonProjection = {
  lines: [],
  blockToLines: new Map(),
};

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
  const [status, setStatus] = useState<ExecutionStatus>('IDLE');
  const [speed, setSpeed] = useState<ExecutionSpeed>('normal');
  const [isMuted, setIsMuted] = useState(false);
  const [isPythonOpen, setIsPythonOpen] = useState(true);
  const [activeLines, setActiveLines] = useState<number[]>([]);
  const [loopInfo, setLoopInfo] = useState<LoopIterationInfo | undefined>(undefined);
  const [blocksUsed, setBlocksUsed] = useState(0);
  const [pythonProjection, setPythonProjection] = useState<PythonProjection>(EMPTY_PROJECTION);

  const blocklyContainerRef = useRef<HTMLDivElement | null>(null);
  const blocklyControllerRef = useRef<BlocklyController | null>(null);
  const sceneContainerRef = useRef<HTMLDivElement | null>(null);
  const sceneControllerRef = useRef<Scene3DController | null>(null);

  useEffect(() => {
    const container = blocklyContainerRef.current;
    if (!container) return;

    const syncFromWorkspace = (ctrl: BlocklyController) => {
      setBlocksUsed(ctrl.getConnectedBlockCount());
      setPythonProjection(ctrl.getPythonProjection());
    };

    const controller = new BlocklyController(container, {
      onWorkspaceChange: () => {
        syncFromWorkspace(controller);
      },
    });
    blocklyControllerRef.current = controller;
    syncFromWorkspace(controller);

    return () => {
      controller.dispose();
      blocklyControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const container = sceneContainerRef.current;
    if (!container) return;

    const sceneController = new Scene3DController(container);
    sceneController.loadGridLevel(DEMO_LEVEL);
    sceneControllerRef.current = sceneController;

    return () => {
      sceneController.dispose();
      sceneControllerRef.current = null;
    };
  }, []);

  const handlePaneResize = useCallback(() => {
    blocklyControllerRef.current?.resize();
    sceneControllerRef.current?.resize();
  }, []);

  const handleRunPreview = () => {
    setStatus('RUNNING');
    blocklyControllerRef.current?.setLocked(true);
    const firstLine = pythonProjection.lines[0]?.lineNumber;
    setActiveLines(firstLine ? [firstLine] : []);
    setLoopInfo(undefined);
  };

  const handleStepPreview = () => {
    if (pythonProjection.lines.length === 0) return;
    setStatus('STEP_PAUSED');
    blocklyControllerRef.current?.setLocked(true);
    setActiveLines((prev) => {
      const next = prev.length === 0 ? 1 : (prev[0] % pythonProjection.lines.length) + 1;
      const line = pythonProjection.lines[next - 1];
      blocklyControllerRef.current?.highlightBlock(line?.blockId ?? null);
      return [next];
    });
  };

  const handleResetPreview = () => {
    setStatus('IDLE');
    blocklyControllerRef.current?.setLocked(false);
    blocklyControllerRef.current?.highlightBlock(null);
    setActiveLines([]);
    setLoopInfo(undefined);
  };

  return (
    <SplitLayout
      onPaneResize={handlePaneResize}
      header={
        <LevelHeader
          levelOrder={1}
          levelTitle="Gatinho Aventureiro 3D"
          levelSubtitle="Guie o gatinho pelos peixinhos até a caminha aconchegante!"
          blocksUsed={blocksUsed}
          idealBlockCount={4}
          onOpenLevelSelect={() => undefined}
          onRequestHint={() => undefined}
        />
      }
      toolbar={
        <Toolbar
          status={status}
          speed={speed}
          isMuted={isMuted}
          isPythonOpen={isPythonOpen}
          loopInfo={loopInfo}
          onRun={handleRunPreview}
          onStep={handleStepPreview}
          onReset={handleResetPreview}
          onSpeedChange={setSpeed}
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
              onClick={() => sceneControllerRef.current?.rotateCameraLeft()}
              title="Girar câmera 90° para a esquerda"
            >
              ↺ 90°
            </button>
            <button
              id="btn-cam-right"
              type="button"
              className="scene3d-cam-btn"
              onClick={() => sceneControllerRef.current?.rotateCameraRight()}
              title="Girar câmera 90° para a direita"
            >
              ↻ 90°
            </button>
          </div>
        </div>
      }
      pythonPanel={
        <PythonPanel
          lines={pythonProjection.lines}
          activeLines={activeLines}
          isOpen={isPythonOpen}
          onToggle={() => setIsPythonOpen((prev) => !prev)}
          onHoverBlock={(blockId) => {
            blocklyControllerRef.current?.highlightBlock(blockId);
          }}
        />
      }
    />
  );
}
