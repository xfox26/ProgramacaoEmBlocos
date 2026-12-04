import { useCallback, useEffect, useRef, useState } from 'react';
import { BlocklyController } from '../blockly';
import type {
  ExecutionSpeed,
  ExecutionStatus,
  LoopIterationInfo,
  PythonProjection,
} from '../types';
import { LevelHeader, PythonPanel, SplitLayout, Toolbar } from '../ui';

const EMPTY_PROJECTION: PythonProjection = {
  lines: [],
  blockToLines: new Map(),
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

  const handlePaneResize = useCallback(() => {
    blocklyControllerRef.current?.resize();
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
        <div className="pane-placeholder">
          <div className="pane-placeholder-card">
            <h2 className="pane-placeholder-title">Mundo 3D do Gatinho (Etapa 2)</h2>
            <p className="pane-placeholder-text">
              O cenário Three.js com grade, peixinhos e o Gatinho Aventureiro será renderizado
              nesta área.
            </p>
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
