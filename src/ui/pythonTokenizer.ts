export type PythonTokenType =
  | 'keyword'
  | 'function'
  | 'number'
  | 'comment'
  | 'operator'
  | 'punctuation'
  | 'identifier'
  | 'whitespace';

export interface PythonToken {
  type: PythonTokenType;
  value: string;
}

const PYTHON_KEYWORDS = new Set([
  'for',
  'in',
  'range',
  'if',
  'elif',
  'else',
  'while',
  'def',
  'return',
  'pass',
  'break',
  'continue',
  'True',
  'False',
  'and',
  'or',
  'not',
]);

const TOKEN_PATTERN =
  /(\s+|#.*$|[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[():,]|==|!=|<=|>=|\/\/|\+=|-=|\*=|[=+\-*/%<>])/;

/**
 * Tokeniza uma linha de código Python para colorização leve (somente leitura e editor Hardcore),
 * evitando dependências pesadas como Monaco ou CodeMirror.
 */
export function tokenizePythonLine(line: string): PythonToken[] {
  if (line.length === 0) {
    return [];
  }

  const rawParts = line.split(TOKEN_PATTERN).filter((part) => part.length > 0);
  const tokens: PythonToken[] = [];

  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];
    if (part === undefined) continue;

    if (/^\s+$/.test(part)) {
      tokens.push({ type: 'whitespace', value: part });
    } else if (part.startsWith('#')) {
      tokens.push({ type: 'comment', value: part });
    } else if (/^\d+(?:\.\d+)?$/.test(part)) {
      tokens.push({ type: 'number', value: part });
    } else if (/^(?:==|!=|<=|>=|\/\/|\+=|-=|\*=|[=+\-*/%<>])$/.test(part)) {
      tokens.push({ type: 'operator', value: part });
    } else if (/^[():,]$/.test(part)) {
      tokens.push({ type: 'punctuation', value: part });
    } else if (PYTHON_KEYWORDS.has(part)) {
      tokens.push({ type: 'keyword', value: part });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(part)) {
      const nextPart = rawParts[i + 1];
      const isCall = nextPart === '(';
      tokens.push({ type: isCall ? 'function' : 'identifier', value: part });
    } else {
      tokens.push({ type: 'identifier', value: part });
    }
  }

  return tokens;
}
