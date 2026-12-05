import type { PythonLine, PythonProjection } from '../../types';

const MARKER_REGEX = /\s?#@@BID:([^\n]+)@@$/;

/**
 * Anexa o identificador do bloco ao final da linha Python gerada (ADR-007).
 */
export function formatBlockMarker(blockId: string): string {
  return ` #@@BID:${blockId}@@`;
}

/**
 * Sanitiza a contagem de repetições do bloco `repita` para evitar injeção de código
 * ou valores inválidos/negativos.
 */
export function sanitizeRepeatCount(rawValue: unknown, max = 99): number {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) return 1;
  return Math.max(0, Math.min(max, Math.trunc(numeric)));
}

/**
 * Sanitiza nomes de rotinas/funções para identificadores Python e JS seguros.
 */
export function sanitizeRoutineName(rawValue: unknown): string {
  const cleaned = String(rawValue ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, '_');
  if (cleaned.length === 0) return 'minha_rotina';
  return /^[a-zA-Z_]/.test(cleaned) ? cleaned : `rotina_${cleaned}`;
}

/**
 * Converte o Python instrumentado em projeção limpa para exibição + mapa exato blockId -> linhas.
 */
export function parseInstrumentedPython(rawPython: string): PythonProjection {
  const normalized = rawPython.replace(/\r\n/g, '\n').replace(/\n+$/, '');
  if (normalized.trim().length === 0) {
    return {
      lines: [],
      blockToLines: new Map(),
    };
  }

  const rawLines = normalized.split('\n');
  const lines: PythonLine[] = [];
  const blockToLines = new Map<string, number[]>();

  rawLines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const match = MARKER_REGEX.exec(rawLine);
    const blockId = match ? match[1] : null;
    const code = match ? rawLine.slice(0, match.index) : rawLine;

    lines.push({
      lineNumber,
      code,
      blockId,
    });

    if (blockId) {
      const existing = blockToLines.get(blockId);
      if (existing) {
        existing.push(lineNumber);
      } else {
        blockToLines.set(blockId, [lineNumber]);
      }
    }
  });

  return {
    lines,
    blockToLines,
  };
}
