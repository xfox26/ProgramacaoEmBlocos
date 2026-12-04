import { useEffect, useRef } from 'react';
import type { PythonLine } from '../types';
import { tokenizePythonLine } from './pythonTokenizer';
import styles from './PythonPanel.module.css';

export interface PythonPanelProps {
  lines: PythonLine[];
  activeLines: number[];
  isOpen: boolean;
  onToggle: () => void;
  onHoverBlock?: (blockId: string | null) => void;
}

export function PythonPanel({
  lines,
  activeLines,
  isOpen,
  onToggle,
  onHoverBlock,
}: PythonPanelProps) {
  const activeLineRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    if (!isOpen || activeLines.length === 0) return;
    activeLineRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [isOpen, activeLines]);

  return (
    <section className={styles.panel} aria-label="Código Python em tempo real">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.badge}>PY</span>
          <h2 className={styles.title}>Código Python</h2>
        </div>

        <button
          id="btn-python-collapse"
          type="button"
          className={styles.toggleBtn}
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          {isOpen ? 'Recolher ▾' : 'Mostrar ▴'}
        </button>
      </div>

      {isOpen ? (
        <div className={styles.body}>
          {lines.length === 0 ? (
            <div className={styles.emptyState}>
              Encaixe blocos abaixo de &ldquo;Quando clicar em Executar&rdquo; para ver o código
              Python aparecer aqui!
            </div>
          ) : (
            <ol className={styles.lineList}>
              {lines.map((line, index) => {
                const isActive = activeLines.includes(line.lineNumber);
                const isFirstActive = isActive && activeLines[0] === line.lineNumber;
                const tokens = tokenizePythonLine(line.code);

                return (
                  <li
                    key={`${line.lineNumber}-${index}`}
                    ref={isFirstActive ? activeLineRef : undefined}
                    className={[
                      styles.lineRow,
                      line.blockId ? styles.lineRowInteractive : '',
                      isActive ? styles.lineRowActive : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onMouseEnter={() => {
                      if (line.blockId) onHoverBlock?.(line.blockId);
                    }}
                    onMouseLeave={() => {
                      if (line.blockId) onHoverBlock?.(null);
                    }}
                  >
                    <span className={styles.lineNumber}>{line.lineNumber}</span>
                    <code className={styles.lineCode}>
                      {tokens.map((token, tokenIndex) =>
                        token.type === 'whitespace' ? (
                          token.value
                        ) : (
                          <span
                            key={tokenIndex}
                            className={styles[`tok_${token.type}`]}
                          >
                            {token.value}
                          </span>
                        ),
                      )}
                    </code>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      ) : null}
    </section>
  );
}
