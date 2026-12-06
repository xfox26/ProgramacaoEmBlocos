import { PythonCompileError } from './errors';

export type TokenKind =
  | 'IDENT'
  | 'NUMBER'
  | 'KEYWORD'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'COLON'
  | 'COMMA'
  | 'NEWLINE'
  | 'INDENT'
  | 'DEDENT'
  | 'EOF';

export interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

const KEYWORDS = new Set([
  'def',
  'return',
  'for',
  'in',
  'while',
  'if',
  'elif',
  'else',
  'pass',
  'break',
  'continue',
  'and',
  'or',
  'not',
  'True',
  'False',
]);

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '//', '+=', '-=', '*=']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '=', '<', '>']);

/**
 * Lexer sensível à indentação para o subconjunto Python do Modo Hardcore (Etapa 12.1).
 * Converte tabs em 4 espaços e emite erros didáticos de indentação em PT-BR com número de linha.
 */
export function tokenizePythonSource(source: string): Token[] {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const tokens: Token[] = [];
  const indentStack: number[] = [0];

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx] ?? '';

    // Expande tabs para 4 espaços no prefixo de indentação
    let pos = 0;
    let indent = 0;
    while (pos < rawLine.length) {
      const ch = rawLine[pos];
      if (ch === ' ') {
        indent += 1;
        pos += 1;
      } else if (ch === '\t') {
        indent += 4;
        pos += 1;
      } else {
        break;
      }
    }

    // Ignora linhas vazias ou somente comentários
    if (pos >= rawLine.length || rawLine[pos] === '#') {
      continue;
    }

    const currentIndent = indentStack[indentStack.length - 1] ?? 0;
    if (indent > currentIndent) {
      indentStack.push(indent);
      tokens.push({ kind: 'INDENT', value: '', line: lineNum });
    } else if (indent < currentIndent) {
      while (indentStack.length > 1 && indent < (indentStack[indentStack.length - 1] ?? 0)) {
        indentStack.pop();
        tokens.push({ kind: 'DEDENT', value: '', line: lineNum });
      }
      if (indent !== (indentStack[indentStack.length - 1] ?? 0)) {
        throw new PythonCompileError(
          lineNum,
          'Indentação desalinhada! Alinhe os espaços com o bloco anterior (dica: use 4 espaços por nível).',
        );
      }
    }

    while (pos < rawLine.length) {
      const ch = rawLine[pos]!;

      if (ch === ' ' || ch === '\t') {
        pos += 1;
        continue;
      }

      if (ch === '#') {
        break;
      }

      if (ch === '(') {
        tokens.push({ kind: 'LPAREN', value: '(', line: lineNum });
        pos += 1;
        continue;
      }

      if (ch === ')') {
        tokens.push({ kind: 'RPAREN', value: ')', line: lineNum });
        pos += 1;
        continue;
      }

      if (ch === ':') {
        tokens.push({ kind: 'COLON', value: ':', line: lineNum });
        pos += 1;
        continue;
      }

      if (ch === ',') {
        tokens.push({ kind: 'COMMA', value: ',', line: lineNum });
        pos += 1;
        continue;
      }

      // Operadores de 2 caracteres
      const two = rawLine.slice(pos, pos + 2);
      if (TWO_CHAR_OPS.has(two)) {
        tokens.push({ kind: 'OP', value: two, line: lineNum });
        pos += 2;
        continue;
      }

      if (ONE_CHAR_OPS.has(ch)) {
        tokens.push({ kind: 'OP', value: ch, line: lineNum });
        pos += 1;
        continue;
      }

      // Números inteiros ou decimais simples
      if (/[0-9]/.test(ch)) {
        let end = pos + 1;
        let hasDot = false;
        while (end < rawLine.length) {
          const next = rawLine[end]!;
          if (/[0-9]/.test(next)) {
            end += 1;
          } else if (next === '.' && !hasDot && /[0-9]/.test(rawLine[end + 1] ?? '')) {
            hasDot = true;
            end += 1;
          } else {
            break;
          }
        }
        tokens.push({ kind: 'NUMBER', value: rawLine.slice(pos, end), line: lineNum });
        pos = end;
        continue;
      }

      // Identificadores e palavras-chave
      if (/[A-Za-z_]/.test(ch)) {
        let end = pos + 1;
        while (end < rawLine.length && /[A-Za-z0-9_]/.test(rawLine[end]!)) {
          end += 1;
        }
        const word = rawLine.slice(pos, end);
        tokens.push({
          kind: KEYWORDS.has(word) ? 'KEYWORD' : 'IDENT',
          value: word,
          line: lineNum,
        });
        pos = end;
        continue;
      }

      if (ch === ';' ) {
        throw new PythonCompileError(
          lineNum,
          'Em Python não precisamos de ";" — escreva cada comando em sua própria linha.',
        );
      }

      if (ch === '{' || ch === '}') {
        throw new PythonCompileError(
          lineNum,
          'Em Python não usamos "{" ou "}" — use ":" no final da linha e 4 espaços na linha seguinte.',
        );
      }

      throw new PythonCompileError(
        lineNum,
        `Caractere inesperado "${ch}". Verifique se não há acentos ou símbolos extras no código.`,
      );
    }

    tokens.push({ kind: 'NEWLINE', value: '\n', line: lineNum });
  }

  const lastLine = Math.max(1, lines.length);
  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ kind: 'DEDENT', value: '', line: lastLine });
  }

  tokens.push({ kind: 'EOF', value: '', line: lastLine });
  return tokens;
}
