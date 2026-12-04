import { useState } from 'react';
import type {
  ExecutionSpeed,
  ExecutionStatus,
  LoopIterationInfo,
  PythonLine,
} from '../types';
import { LevelHeader, PythonPanel, SplitLayout, Toolbar } from '../ui';

const PREVIEW_PYTHON_LINES: PythonLine[] = [
  { lineNumber: 1, code: 'for i in range(3):', blockId: 'preview-loop' },
  { lineNumber: 2, code: '    move_forward()', blockId: 'preview-move' },
  { lineNumber: 3, code: '    pick_item()', blockId: 'preview-pick' },
  { lineNumber: 4, code: 'turn_right()', blockId: 'preview-turn' },
];

export function App() {
  const [status, setStatus] = useState<ExecutionStatus>('IDLE');
  const [speed, setSpeed] = useState<ExecutionSpeed>('normal');
  const [isMuted, setIsMuted] = useState(false);
  const [isPythonOpen, setIsPythonOpen] = useState(true);
  const [activeLines, setActiveLines] = useState<number[]>([]);
  const [loopInfo, setLoopInfo] = useState<LoopIterationInfo | undefined>(undefined);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);

  const handleRunPreview = () => {
    setStatus('RUNNING');
    setActiveLines([2]);
    setLoopInfo({ blockId: 'preview-loop', current: 1, total: 3 });
  };

  const handleStepPreview = () => {
    setStatus('STEP_PAUSED');
    setActiveLines((prev) => {
      const next = prev.length === 0 ? 1 : (prev[0] % PREVIEW_PYTHON_LINES.length) + 1;
      return [next];
    });
  };

  const handleResetPreview = () => {
    setStatus('IDLE');
    setActiveLines([]);
    setLoopInfo(undefined);
  };

  return (
    <SplitLayout
      header={
        <LevelHeader
          levelOrder={1}
          levelTitle="Gatinho Aventureiro 3D"
          levelSubtitle="Guie o gatinho pelos peixinhos até a caminha aconchegante!"
          blocksUsed={4}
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
      leftPane={
        <div className="pane-placeholder">
          <div className="pane-placeholder-card">
            <h2 className="pane-placeholder-title">Painel de Blocos (Etapa 1.2)</h2>
            <p className="pane-placeholder-text">
              O editor visual Google Blockly em PT-BR será montado aqui na próxima etapa.
              {hoveredBlockId ? ` Bloco em destaque: ${hoveredBlockId}` : ''}
            </p>
          </div>
        </div>
      }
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
          lines={PREVIEW_PYTHON_LINES}
          activeLines={activeLines}
          isOpen={isPythonOpen}
          onToggle={() => setIsPythonOpen((prev) => !prev)}
          onHoverBlock={setHoveredBlockId}
        />
      }
    />
  );
}
