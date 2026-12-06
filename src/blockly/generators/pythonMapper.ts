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
 * Sanitiza quantidade de passos (modo 360°) garantindo faixa positiva segura (1..max).
 */
export function sanitizeStepAmount(rawValue: unknown, max = 20): number {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) return 1;
  return Math.max(1, Math.min(max, Math.trunc(numeric)));
}

/**
 * Sanitiza ângulos em graus (modo 360°) evitando injeção ou valores absurdos.
 */
export function sanitizeAngleDeg(rawValue: unknown): number {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) return 90;
  return Math.max(-720, Math.min(720, Math.trunc(numeric)));
}

const PYTHON_RESERVED_WORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

/**
 * Sanitiza nomes de rotinas/funções/variáveis para identificadores Python e JS seguros,
 * normalizando acentos PT-BR e evitando colisão com palavras reservadas do Python.
 */
export function sanitizeRoutineName(rawValue: unknown): string {
  const cleaned = String(rawValue ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (cleaned.length === 0) return 'minha_rotina';
  const validStart = /^[a-zA-Z_]/.test(cleaned) ? cleaned : `rotina_${cleaned}`;
  return PYTHON_RESERVED_WORDS.has(validStart) ? `rotina_${validStart}` : validStart;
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
