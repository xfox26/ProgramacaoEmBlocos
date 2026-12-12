import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { CodingMode, ExecutionStatus, LevelTheme } from '../types';
import styles from './SplitLayout.module.css';

export type MobilePaneTab = 'blocks' | 'stage' | 'python';

export interface SplitLayoutProps {
  header: ReactNode;
  toolbar: ReactNode;
  leftPane: ReactNode;
  rightPane: ReactNode;
  pythonPanel?: ReactNode;
  isPythonOpen?: boolean;
  mobileTab?: MobilePaneTab;
  onMobileTabChange?: (tab: MobilePaneTab) => void;
  leftTabLabel?: string;
  leftTabIcon?: string;
  initialLeftPercent?: number;
  initialPythonHeight?: number;
  onPaneResize?: () => void;
  theme?: LevelTheme;
  codingMode?: CodingMode;
  executionStatus?: ExecutionStatus;
}

const MIN_LEFT_PERCENT = 32;
const MAX_LEFT_PERCENT = 68;
const MIN_PYTHON_HEIGHT = 110;
const MAX_PYTHON_HEIGHT = 360;

function clampPercent(value: number): number {
  return Math.min(MAX_LEFT_PERCENT, Math.max(MIN_LEFT_PERCENT, value));
}

function clampPythonHeight(value: number): number {
  return Math.min(MAX_PYTHON_HEIGHT, Math.max(MIN_PYTHON_HEIGHT, value));
}

export function SplitLayout({
  header,
  toolbar,
  leftPane,
  rightPane,
  pythonPanel,
  isPythonOpen = true,
  mobileTab = 'blocks',
  onMobileTabChange,
  leftTabLabel = 'Blocos',
  leftTabIcon = '🧩',
  initialLeftPercent = 48,
  initialPythonHeight = 185,
  onPaneResize,
  theme = 'meadow',
  codingMode = 'blocks',
  executionStatus = 'IDLE',
}: SplitLayoutProps) {
  const [leftPercent, setLeftPercent] = useState<number>(() => clampPercent(initialLeftPercent));
  const [pythonHeight, setPythonHeight] = useState<number>(() =>
    clampPythonHeight(initialPythonHeight),
  );
  const [isDraggingX, setIsDraggingX] = useState(false);
  const [isDraggingY, setIsDraggingY] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLElement | null>(null);

  // Dispara resize do Blockly e Three.js após o commit do React (L-06)
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      onPaneResize?.();
    });
    return () => cancelAnimationFrame(raf);
  }, [leftPercent, pythonHeight, isPythonOpen, mobileTab, onPaneResize]);

  const updateFromClientX = useCallback((clientX: number) => {
    const container = workspaceRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    const nextPercent = ((clientX - rect.left) / rect.width) * 100;
    setLeftPercent(clampPercent(nextPercent));
  }, []);

  const updateFromClientY = useCallback((clientY: number) => {
    const rightEl = rightPaneRef.current;
    if (!rightEl) return;
    const rect = rightEl.getBoundingClientRect();
    if (rect.height <= 0) return;
    const nextHeight = rect.bottom - clientY;
    setPythonHeight(clampPythonHeight(nextHeight));
  }, []);

  const handlePointerDownX = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingX(true);
    updateFromClientX(event.clientX);
  };

  const handlePointerMoveX = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingX) return;
    updateFromClientX(event.clientX);
  };

  const handlePointerUpX = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingX) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDraggingX(false);
  };

  const handleKeyDownX = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setLeftPercent((prev) => clampPercent(prev - 2));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setLeftPercent((prev) => clampPercent(prev + 2));
    }
  };

  const handlePointerDownY = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingY(true);
    updateFromClientY(event.clientY);
  };

  const handlePointerMoveY = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingY) return;
    updateFromClientY(event.clientY);
  };

  const handlePointerUpY = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingY) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDraggingY(false);
  };

  const handleKeyDownY = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setPythonHeight((prev) => clampPythonHeight(prev + 16));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setPythonHeight((prev) => clampPythonHeight(prev - 16));
    }
  };

  return (
    <div
      className={styles.shell}
      data-theme={theme}
      data-coding-mode={codingMode}
      data-exec-status={executionStatus}
    >
      <header className={styles.topBar}>
        {header}
        {toolbar}
      </header>

      <nav className={styles.mobileTabs} role="tablist" aria-label="Alternar área visível">
        <button
          id="tab-mobile-blocks"
          type="button"
          role="tab"
          aria-selected={mobileTab === 'blocks'}
          className={`${styles.mobileTabBtn} ${
            mobileTab === 'blocks' ? styles.mobileTabBtnActive : ''
          }`}
          onClick={() => onMobileTabChange?.('blocks')}
        >
          <span aria-hidden="true">{leftTabIcon}</span>
          <span>{leftTabLabel}</span>
        </button>
        <button
          id="tab-mobile-stage"
          type="button"
          role="tab"
          aria-selected={mobileTab === 'stage'}
          className={`${styles.mobileTabBtn} ${
            mobileTab === 'stage' ? styles.mobileTabBtnActive : ''
          }`}
          onClick={() => onMobileTabChange?.('stage')}
        >
          <span aria-hidden="true">🐱</span>
          <span>Mundo 3D</span>
        </button>
        {pythonPanel ? (
          <button
            id="tab-mobile-python"
            type="button"
            role="tab"
            aria-selected={mobileTab === 'python'}
            className={`${styles.mobileTabBtn} ${
              mobileTab === 'python' ? styles.mobileTabBtnActive : ''
            }`}
            onClick={() => onMobileTabChange?.('python')}
          >
            <span aria-hidden="true">🐍</span>
            <span>Python</span>
          </button>
        ) : null}
      </nav>

      <main ref={workspaceRef} className={styles.workspace} data-mobile-tab={mobileTab}>
        <section
          className={`${styles.leftPane} ${
            mobileTab === 'blocks' ? styles.mobilePaneActive : styles.mobilePaneHidden
          }`}
          style={{ width: `${leftPercent}%` }}
          aria-label="Área de programação em blocos"
        >
          {leftPane}
        </section>

        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Redimensionar painéis"
          aria-valuemin={MIN_LEFT_PERCENT}
          aria-valuemax={MAX_LEFT_PERCENT}
          aria-valuenow={Math.round(leftPercent)}
          className={`${styles.divider} ${isDraggingX ? styles.dividerDragging : ''}`}
          onPointerDown={handlePointerDownX}
          onPointerMove={handlePointerMoveX}
          onPointerUp={handlePointerUpX}
          onPointerCancel={handlePointerUpX}
          onKeyDown={handleKeyDownX}
        >
          <span className={styles.dividerGrip} aria-hidden="true" />
        </div>

        <section
          ref={rightPaneRef}
          className={`${styles.rightPane} ${
            mobileTab !== 'blocks' ? styles.mobilePaneActive : styles.mobilePaneHidden
          }`}
          aria-label="Mundo 3D e código Python"
        >
          <div
            className={`${styles.stageArea} ${
              mobileTab === 'python' ? styles.mobileStageHidden : ''
            }`}
          >
            {rightPane}
          </div>

          {pythonPanel ? (
            <>
              {isPythonOpen ? (
                <div
                  role="separator"
                  tabIndex={0}
                  aria-orientation="horizontal"
                  aria-label="Redimensionar painel de código Python"
                  aria-valuemin={MIN_PYTHON_HEIGHT}
                  aria-valuemax={MAX_PYTHON_HEIGHT}
                  aria-valuenow={Math.round(pythonHeight)}
                  className={`${styles.dividerH} ${isDraggingY ? styles.dividerDragging : ''}`}
                  onPointerDown={handlePointerDownY}
                  onPointerMove={handlePointerMoveY}
                  onPointerUp={handlePointerUpY}
                  onPointerCancel={handlePointerUpY}
                  onKeyDown={handleKeyDownY}
                >
                  <span className={styles.dividerGripH} aria-hidden="true" />
                </div>
              ) : null}

              <div
                className={`${styles.pythonDock} ${
                  !isPythonOpen ? styles.pythonDockCollapsedDesktop : ''
                } ${mobileTab === 'python' ? styles.mobilePythonFull : styles.mobilePythonHidden}`}
                style={isPythonOpen ? { height: `${pythonHeight}px` } : undefined}
              >
                {pythonPanel}
              </div>
            </>
          ) : null}
        </section>
      </main>
    </div>
  );
}
