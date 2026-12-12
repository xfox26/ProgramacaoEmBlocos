import { useEffect, useRef, type CSSProperties } from 'react';
import type { PythonLine } from '../types';
import { tokenizePythonLine } from './pythonTokenizer';
import styles from './PythonPanel.module.css';

export interface PythonPanelProps {
  lines: PythonLine[];
  activeLines: number[];
  isOpen: boolean;
  onToggle: () => void;
  onHoverBlock?: (blockId: string | null) => void;
  hoveredBlockId?: string | null;
}

/**
 * Retorna a cor exata da categoria Blockly correspondente a uma linha de código Python,
 * criando a ponte visual cromática entre os blocos e o código gerado.
 */
export function getPythonLineCategoryColor(code: string): string {
  const trimmed = code.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    return '#06B6D4';
  }

  // Controle: for / if / else / elif / while
  if (/^(?:for|if|elif|while)\b|^else\b/.test(trimmed)) {
    return '#F59E0B';
  }

  // Funções: def / return
  if (/^(?:def|return)\b/.test(trimmed)) {
    return '#A855F7';
  }

  // Movimento: move_forward / move_backward / strafe_* / turn_*
  if (/^(?:move_forward|move_backward|strafe_|turn_)/.test(trimmed)) {
    return '#3B82F6';
  }

  // Ações: jump / pick_item / drop_item
  if (/^(?:jump|pick_item|drop_item)\b/.test(trimmed)) {
    return '#10B981';
  }

  // Furtivo: hide / wait / meow / push / pull
  if (/^(?:hide|wait|meow|push|pull)\b/.test(trimmed)) {
    return '#6366F1';
  }

  // Variáveis: atribuição (=, excluindo ==, !=, <=, >=)
  if (/^[a-zA-Z_]\w*\s*(?:\+|-|\*)?=(?!=)/.test(trimmed) || /(?<![=!<>])=(?!=)/.test(trimmed)) {
    return '#F43F5E';
  }

  // Sensores / Geral (fallback)
  return '#06B6D4';
}

export function PythonPanel({
  lines,
  activeLines,
  isOpen,
  onToggle,
  onHoverBlock,
  hoveredBlockId = null,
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
                const isBlockHovered = Boolean(hoveredBlockId && line.blockId === hoveredBlockId);
                const categoryColor = getPythonLineCategoryColor(line.code);
                const tokens = tokenizePythonLine(line.code);

                return (
                  <li
                    key={`${line.lineNumber}-${index}`}
                    ref={isFirstActive ? activeLineRef : undefined}
                    className={[
                      styles.lineRow,
                      line.blockId ? styles.lineRowInteractive : '',
                      isBlockHovered ? styles.lineRowHovered : '',
                      isActive ? styles.lineRowActive : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ '--line-cat-color': categoryColor } as CSSProperties}
                    onMouseEnter={() => {
                      if (line.blockId) onHoverBlock?.(line.blockId);
                    }}
                    onMouseLeave={() => {
                      if (line.blockId) onHoverBlock?.(null);
                    }}
                  >
                    <span className={styles.gutterIndicator} aria-hidden="true">
                      {isActive ? <span className={styles.activeArrow}>▶</span> : null}
                    </span>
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
