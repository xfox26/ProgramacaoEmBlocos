import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import styles from './SplitLayout.module.css';

export interface SplitLayoutProps {
  header: ReactNode;
  toolbar: ReactNode;
  leftPane: ReactNode;
  rightPane: ReactNode;
  pythonPanel?: ReactNode;
  initialLeftPercent?: number;
  onPaneResize?: () => void;
}

const MIN_LEFT_PERCENT = 32;
const MAX_LEFT_PERCENT = 68;

function clampPercent(value: number): number {
  return Math.min(MAX_LEFT_PERCENT, Math.max(MIN_LEFT_PERCENT, value));
}

export function SplitLayout({
  header,
  toolbar,
  leftPane,
  rightPane,
  pythonPanel,
  initialLeftPercent = 48,
  onPaneResize,
}: SplitLayoutProps) {
  const [leftPercent, setLeftPercent] = useState<number>(() => clampPercent(initialLeftPercent));
  const [isDragging, setIsDragging] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const container = workspaceRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const nextPercent = ((clientX - rect.left) / rect.width) * 100;
      setLeftPercent(clampPercent(nextPercent));
      onPaneResize?.();
    },
    [onPaneResize],
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    updateFromClientX(event.clientX);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientX(event.clientX);
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDragging(false);
    onPaneResize?.();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setLeftPercent((prev) => clampPercent(prev - 2));
      onPaneResize?.();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setLeftPercent((prev) => clampPercent(prev + 2));
      onPaneResize?.();
    }
  };

  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        {header}
        {toolbar}
      </header>

      <main ref={workspaceRef} className={styles.workspace}>
        <section
          className={styles.leftPane}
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
          className={`${styles.divider} ${isDragging ? styles.dividerDragging : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
        >
          <span className={styles.dividerGrip} aria-hidden="true" />
        </div>

        <section className={styles.rightPane} aria-label="Mundo 3D e código Python">
          <div className={styles.stageArea}>{rightPane}</div>
          {pythonPanel ? <div className={styles.pythonDock}>{pythonPanel}</div> : null}
        </section>
      </main>
    </div>
  );
}
