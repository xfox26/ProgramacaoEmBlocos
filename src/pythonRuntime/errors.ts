/**
 * Erro didático em PT-BR emitido pelo lexer, parser ou validador Python (Modo Hardcore — Etapa 12.1).
 */
export class PythonCompileError extends Error {
  public readonly line: number;
  public readonly messagePtBr: string;

  constructor(line: number, messagePtBr: string) {
    super(`Linha ${line}: ${messagePtBr}`);
    this.name = 'PythonCompileError';
    this.line = line;
    this.messagePtBr = `Linha ${line}: ${messagePtBr}`;
  }
}
