import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { getAllowedPythonApiForLevel, type PythonApiDocItem } from '../pythonRuntime';
import type { ExecutionStatus, LevelDefinition } from '../types';
import { tokenizePythonLine } from './pythonTokenizer';
import styles from './PythonEditorPane.module.css';

export interface PythonEditorPaneProps {
  level: LevelDefinition;
  code: string;
  status: ExecutionStatus;
  activeLines: number[];
  errorLine: number | null;
  errorMessage: string | null;
  onChange: (nextCode: string) => void;
}

function getInsertSnippet(item: PythonApiDocItem): string {
  if (item.kind === 'syntax') {
    if (item.name === 'for') return 'for i in range(3):\n    ';
    if (item.name === 'while') return 'while not at_goal():\n    ';
    if (item.name === 'if') return 'if path_clear():\n    ';
    if (item.name === 'def') return 'def minha_rotina():\n    ';
    if (item.name === 'var') return 'passos = 3';
  }
  if (item.acceptsArg) {
    return item.paramKind === 'angleDeg' ? `${item.name}(90)` : `${item.name}(3)`;
  }
  return `${item.name}()`;
}

export function PythonEditorPane({
  level,
  code,
  status,
  activeLines,
  errorLine,
  errorMessage,
  onChange,
}: PythonEditorPaneProps) {
  const [isGuideOpen, setIsGuideOpen] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const isLocked = status === 'RUNNING' || status === 'STEP_PAUSED';
  const api = useMemo(() => getAllowedPythonApiForLevel(level), [level]);
  const activeSet = useMemo(() => new Set(activeLines), [activeLines]);
  const lines = useMemo(() => (code.length > 0 ? code.split('\n') : ['']), [code]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (backdropRef.current) {
      backdropRef.current.scrollTop = ta.scrollTop;
      backdropRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isLocked) return;
    const ta = event.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;

    if (event.key === 'Tab') {
      event.preventDefault();
      if (event.shiftKey) {
        const lineStart = code.lastIndexOf('\n', start - 1) + 1;
        const linePrefix = code.slice(lineStart, start);
        const spacesToRemove = linePrefix.startsWith('    ')
          ? 4
          : linePrefix.startsWith('  ')
            ? 2
            : linePrefix.startsWith(' ')
              ? 1
              : 0;
        if (spacesToRemove > 0) {
          const next = code.slice(0, lineStart) + code.slice(lineStart + spacesToRemove);
          onChange(next);
          requestAnimationFrame(() => {
            ta.selectionStart = Math.max(lineStart, start - spacesToRemove);
            ta.selectionEnd = Math.max(lineStart, end - spacesToRemove);
          });
        }
        return;
      }

      const next = `${code.slice(0, start)}    ${code.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = start + 4;
        ta.selectionEnd = start + 4;
      });
      return;
    }

    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const lineStart = code.lastIndexOf('\n', start - 1) + 1;
      const currentLine = code.slice(lineStart, start);
      const leadingMatch = /^(\s*)/.exec(currentLine);
      const baseIndent = leadingMatch ? leadingMatch[1]! : '';
      const trimmedBeforeCursor = currentLine.trimEnd();
      const extraIndent = trimmedBeforeCursor.endsWith(':') ? '    ' : '';
      const insertion = `\n${baseIndent}${extraIndent}`;
      const next = `${code.slice(0, start)}${insertion}${code.slice(end)}`;
      onChange(next);
      const nextPos = start + insertion.length;
      requestAnimationFrame(() => {
        ta.selectionStart = nextPos;
        ta.selectionEnd = nextPos;
        syncScroll();
      });
    }
  };

  const handleInsertChip = (item: PythonApiDocItem) => {
    if (isLocked) return;
    const snippet = getInsertSnippet(item);
    const ta = textareaRef.current;
    if (!ta) {
      const next = code.trim().length > 0 ? `${code}\n${snippet}` : snippet;
      onChange(next);
      return;
    }

    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const prefix = code.slice(0, start);
    const needsNewline =
      prefix.length > 0 && !prefix.endsWith('\n') && !prefix.endsWith(' ') && !prefix.endsWith('(');
    const insertion = `${needsNewline ? '\n' : ''}${snippet}`;
    const next = `${prefix}${insertion}${code.slice(end)}`;
    onChange(next);
    const nextPos = start + insertion.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = nextPos;
      ta.selectionEnd = nextPos;
      syncScroll();
    });
  };

  const placeholderText =
    level.movementMode === 'free360'
      ? '# Modo Hardcore 360° — digite Python puro!\n# Exemplo:\nmove_forward(3)\nturn_right(90)'
      : '# Modo Hardcore — digite Python puro!\n# Exemplo:\nmove_forward()\nturn_right()';

  return (
    <div className={styles.wrapper} aria-label="Editor Python Modo Hardcore">
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <span className={styles.badge}>🔥 MODO HARDCORE</span>
          <span className={styles.subtitle}>Python Puro</span>
        </div>
        <button
          id="btn-toggle-py-guide"
          type="button"
          className={`${styles.guideToggle} ${isGuideOpen ? styles.guideToggleActive : ''}`}
          aria-expanded={isGuideOpen}
          onClick={() => setIsGuideOpen((prev) => !prev)}
        >
          <span aria-hidden="true">📖</span>
          <span>{isGuideOpen ? 'Ocultar Guia' : 'Guia de Comandos'}</span>
        </button>
      </div>

      {isGuideOpen ? (
        <div className={styles.guideBox} aria-label="Guia rápido de comandos Python da missão">
          <div className={styles.guideHint}>
            Clique em um comando para inserir no cursor (use <strong>Tab</strong> para 4 espaços):
          </div>
          <div className={styles.chips}>
            {api.docs.map((item) => (
              <button
                key={`${item.kind}-${item.name}`}
                type="button"
                className={`${styles.chip} ${
                  item.kind === 'sensor'
                    ? styles.chipSensor
                    : item.kind === 'syntax'
                      ? styles.chipSyntax
                      : styles.chipAction
                }`}
                onClick={() => handleInsertChip(item)}
                disabled={isLocked}
                title={item.descriptionPtBr}
              >
                <code>{item.signature}</code>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={`${styles.editorFrame} ${isLocked ? styles.editorLocked : ''}`}>
        <div ref={gutterRef} className={styles.gutter} aria-hidden="true">
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const isActive = activeSet.has(lineNum);
            const isError = errorLine === lineNum;
            return (
              <div
                key={lineNum}
                className={[
                  styles.gutterLine,
                  isActive ? styles.gutterLineActive : '',
                  isError ? styles.gutterLineError : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {isError ? '⚠' : isActive ? '▶' : lineNum}
              </div>
            );
          })}
        </div>

        <div className={styles.codeArea}>
          <div ref={backdropRef} className={styles.backdrop} aria-hidden="true">
            {lines.map((lineText, idx) => {
              const lineNum = idx + 1;
              const isActive = activeSet.has(lineNum);
              const isError = errorLine === lineNum;
              const tokens = tokenizePythonLine(lineText);

              return (
                <div
                  key={lineNum}
                  className={[
                    styles.codeLine,
                    isActive ? styles.codeLineActive : '',
                    isError ? styles.codeLineError : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {tokens.length > 0
                    ? tokens.map((token, tIdx) => (
                        <span key={tIdx} className={styles[`tok_${token.type}`]}>
                          {token.value}
                        </span>
                      ))
                    : '\u00A0'}
                </div>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            id="python-hardcore-editor"
            className={styles.textarea}
            value={code}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onScroll={syncScroll}
            readOnly={isLocked}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            placeholder={placeholderText}
            aria-label="Código Python da missão"
          />
        </div>
      </div>

      {errorMessage && errorLine !== null ? (
        <div className={styles.errorBar} role="alert">
          <span aria-hidden="true">⚠️</span>
          <span>{errorMessage}</span>
        </div>
      ) : null}
    </div>
  );
}
