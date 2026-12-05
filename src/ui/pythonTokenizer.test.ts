import { describe, expect, it } from 'vitest';
import { tokenizePythonLine } from './pythonTokenizer';

describe('tokenizePythonLine', () => {
  it('classifica laço for in range com palavras-chave e número', () => {
    const tokens = tokenizePythonLine('for i in range(4):');

    expect(tokens).toEqual([
      { type: 'keyword', value: 'for' },
      { type: 'whitespace', value: ' ' },
      { type: 'identifier', value: 'i' },
      { type: 'whitespace', value: ' ' },
      { type: 'keyword', value: 'in' },
      { type: 'whitespace', value: ' ' },
      { type: 'keyword', value: 'range' },
      { type: 'punctuation', value: '(' },
      { type: 'number', value: '4' },
      { type: 'punctuation', value: ')' },
      { type: 'punctuation', value: ':' },
    ]);
  });

  it('classifica indentação e chamadas de função em inglês', () => {
    const tokens = tokenizePythonLine('    move_forward()');

    expect(tokens).toEqual([
      { type: 'whitespace', value: '    ' },
      { type: 'function', value: 'move_forward' },
      { type: 'punctuation', value: '(' },
      { type: 'punctuation', value: ')' },
    ]);
  });

  it('preserva comentários e retorna lista vazia para linha em branco', () => {
    expect(tokenizePythonLine('')).toEqual([]);
    expect(tokenizePythonLine('# comentário')).toEqual([
      { type: 'comment', value: '# comentário' },
    ]);
  });

  it('classifica operadores aritméticos e de atribuição (=, +, -, *) como operator', () => {
    const tokens = tokenizePythonLine('passos = n * 3 + 1 - 2');
    const ops = tokens.filter((t) => t.type === 'operator').map((t) => t.value);
    expect(ops).toEqual(['=', '*', '+', '-']);
  });
});
