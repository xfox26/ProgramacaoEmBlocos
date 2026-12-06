import type { BinaryOp, ExprNode, ProgramNode, StmtNode } from './ast';
import { PythonCompileError } from './errors';
import { tokenizePythonSource, type Token, type TokenKind } from './lexer';

const MAX_AST_DEPTH = 40;

class PythonParser {
  private readonly tokens: Token[];
  private pos = 0;
  private depth = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  public parseProgram(): ProgramNode {
    const body = this.parseStatementList('EOF');
    return { type: 'Program', body };
  }

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] ?? this.tokens[this.tokens.length - 1]!;
  }

  private advance(): Token {
    const tok = this.peek();
    if (this.pos < this.tokens.length - 1) {
      this.pos += 1;
    }
    return tok;
  }

  private match(kind: TokenKind, value?: string): Token | null {
    const tok = this.peek();
    if (tok.kind === kind && (value === undefined || tok.value === value)) {
      return this.advance();
    }
    return null;
  }

  private expect(kind: TokenKind, expectedDesc: string, value?: string): Token {
    const tok = this.peek();
    if (tok.kind === kind && (value === undefined || tok.value === value)) {
      return this.advance();
    }
    throw new PythonCompileError(tok.line, expectedDesc);
  }

  private parseStatementList(stopKind: 'EOF' | 'DEDENT'): StmtNode[] {
    const stmts: StmtNode[] = [];
    while (true) {
      while (this.match('NEWLINE')) {
        // pula quebras extras
      }
      const tok = this.peek();
      if (tok.kind === 'EOF' || tok.kind === stopKind) {
        break;
      }
      if (tok.kind === 'INDENT') {
        throw new PythonCompileError(
          tok.line,
          'Indentação inesperada! Só indente linhas que estejam dentro de if, for, while ou def.',
        );
      }
      stmts.push(this.parseStatement());
    }
    return stmts;
  }

  private parseSuite(headerLine: number, constructLabel: string): StmtNode[] {
    this.expect('COLON', `Faltou ":" no final da linha do "${constructLabel}".`);
    if (!this.match('NEWLINE')) {
      const next = this.peek();
      throw new PythonCompileError(
        next.line,
        `Coloque os comandos dentro do "${constructLabel}" na linha seguinte com 4 espaços de indentação.`,
      );
    }
    if (!this.match('INDENT')) {
      throw new PythonCompileError(
        headerLine + 1,
        `Esperava um bloco indentado (4 espaços) logo abaixo de "${constructLabel}:".`,
      );
    }

    this.depth += 1;
    if (this.depth > MAX_AST_DEPTH) {
      throw new PythonCompileError(headerLine, 'Muitos blocos aninhados um dentro do outro.');
    }
    try {
      const body = this.parseStatementList('DEDENT');
      this.expect('DEDENT', 'Erro de indentação ao encerrar bloco.');
      if (body.length === 0) {
        throw new PythonCompileError(
          headerLine + 1,
          `O bloco dentro de "${constructLabel}:" não pode ficar vazio (use "pass" se quiser deixá-lo vazio).`,
        );
      }
      return body;
    } finally {
      this.depth -= 1;
    }
  }

  private parseStatement(): StmtNode {
    const tok = this.peek();

    if (tok.kind === 'KEYWORD') {
      switch (tok.value) {
        case 'def':
          return this.parseDef();
        case 'if':
          return this.parseIf();
        case 'while':
          return this.parseWhile();
        case 'for':
          return this.parseForRange();
        case 'return':
          return this.parseReturn();
        case 'pass': {
          this.advance();
          this.expectStatementEnd();
          return { type: 'PassStmt', line: tok.line };
        }
        case 'break': {
          this.advance();
          this.expectStatementEnd();
          return { type: 'BreakStmt', line: tok.line };
        }
        case 'continue': {
          this.advance();
          this.expectStatementEnd();
          return { type: 'ContinueStmt', line: tok.line };
        }
        case 'elif':
        case 'else':
          throw new PythonCompileError(
            tok.line,
            `"${tok.value}" só pode ser usado logo após um bloco "if".`,
          );
        default:
          break;
      }
    }

    // Atribuição: x = expr | x += expr | x -= expr | x *= expr
    if (
      tok.kind === 'IDENT' &&
      this.peek(1).kind === 'OP' &&
      (this.peek(1).value === '=' ||
        this.peek(1).value === '+=' ||
        this.peek(1).value === '-=' ||
        this.peek(1).value === '*=')
    ) {
      const ident = this.advance();
      const opTok = this.advance();
      const value = this.parseExpression();
      this.expectStatementEnd();
      return {
        type: 'AssignStmt',
        name: ident.value,
        op: opTok.value as '=' | '+=' | '-=' | '*=',
        value,
        line: ident.line,
      };
    }

    const expr = this.parseExpression();
    this.expectStatementEnd();
    return { type: 'ExprStmt', expr, line: tok.line };
  }

  private expectStatementEnd(): void {
    const tok = this.peek();
    if (tok.kind === 'NEWLINE') {
      this.advance();
      return;
    }
    if (tok.kind === 'EOF' || tok.kind === 'DEDENT') {
      return;
    }
    throw new PythonCompileError(
      tok.line,
      `Texto inesperado "${tok.value}" no fim da linha. Escreva um comando por linha.`,
    );
  }

  private parseDef(): StmtNode {
    const defTok = this.advance();
    const nameTok = this.expect(
      'IDENT',
      'Esperava o nome da função logo após "def" (ex.: def minha_rotina():).',
    );
    this.expect('LPAREN', `Faltou "(" após o nome da função "${nameTok.value}".`);
    const params: string[] = [];
    if (this.peek().kind !== 'RPAREN') {
      while (true) {
        const paramTok = this.expect(
          'IDENT',
          'Esperava o nome de um parâmetro dentro dos parênteses de "def".',
        );
        if (params.includes(paramTok.value)) {
          throw new PythonCompileError(
            paramTok.line,
            `O parâmetro "${paramTok.value}" foi repetido na definição da função "${nameTok.value}".`,
          );
        }
        params.push(paramTok.value);
        if (!this.match('COMMA')) break;
      }
    }
    this.expect('RPAREN', `Faltou fechar ")" na definição de "def ${nameTok.value}".`);
    const body = this.parseSuite(defTok.line, `def ${nameTok.value}`);
    return {
      type: 'DefStmt',
      name: nameTok.value,
      params,
      body,
      line: defTok.line,
    };
  }

  private parseIf(): StmtNode {
    const ifTok = this.advance();
    const firstTest = this.parseExpression();
    const firstBody = this.parseSuite(ifTok.line, 'if');
    const branches: Array<{ test: ExprNode; body: StmtNode[]; line: number }> = [
      { test: firstTest, body: firstBody, line: ifTok.line },
    ];

    while (this.peek().kind === 'KEYWORD' && this.peek().value === 'elif') {
      const elifTok = this.advance();
      const test = this.parseExpression();
      const body = this.parseSuite(elifTok.line, 'elif');
      branches.push({ test, body, line: elifTok.line });
    }

    let elseBody: StmtNode[] = [];
    if (this.peek().kind === 'KEYWORD' && this.peek().value === 'else') {
      const elseTok = this.advance();
      elseBody = this.parseSuite(elseTok.line, 'else');
    }

    return {
      type: 'IfStmt',
      branches,
      elseBody,
      line: ifTok.line,
    };
  }

  private parseWhile(): StmtNode {
    const whileTok = this.advance();
    const test = this.parseExpression();
    const body = this.parseSuite(whileTok.line, 'while');
    return {
      type: 'WhileStmt',
      test,
      body,
      line: whileTok.line,
    };
  }

  private parseForRange(): StmtNode {
    const forTok = this.advance();
    const targetTok = this.expect(
      'IDENT',
      'Esperava uma variável de contagem após "for" (ex.: for i in range(4):).',
    );
    this.expect('KEYWORD', 'Faltou a palavra "in" no laço "for" (ex.: for i in range(4):).', 'in');
    const rangeTok = this.expect(
      'IDENT',
      'Use "range(...)" no laço "for" (ex.: for i in range(4):).',
      'range',
    );
    this.expect('LPAREN', `Faltou "(" após "${rangeTok.value}".`);
    const args: ExprNode[] = [];
    if (this.peek().kind !== 'RPAREN') {
      while (true) {
        args.push(this.parseExpression());
        if (!this.match('COMMA')) break;
      }
    }
    this.expect('RPAREN', 'Faltou fechar ")" em "range(...)".');
    if (args.length < 1 || args.length > 3) {
      throw new PythonCompileError(
        forTok.line,
        '"range(...)" aceita entre 1 e 3 números (ex.: range(4) ou range(1, 5)).',
      );
    }
    const body = this.parseSuite(forTok.line, 'for');
    return {
      type: 'ForRangeStmt',
      target: targetTok.value,
      args,
      body,
      line: forTok.line,
    };
  }

  private parseReturn(): StmtNode {
    const retTok = this.advance();
    const next = this.peek();
    if (next.kind === 'NEWLINE' || next.kind === 'EOF' || next.kind === 'DEDENT') {
      this.expectStatementEnd();
      return { type: 'ReturnStmt', value: null, line: retTok.line };
    }
    const value = this.parseExpression();
    this.expectStatementEnd();
    return { type: 'ReturnStmt', value, line: retTok.line };
  }

  private parseExpression(): ExprNode {
    return this.parseOr();
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.peek().kind === 'KEYWORD' && this.peek().value === 'or') {
      const op = this.advance();
      const right = this.parseAnd();
      left = { type: 'BinaryExpr', op: 'or', left, right, line: op.line };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseNot();
    while (this.peek().kind === 'KEYWORD' && this.peek().value === 'and') {
      const op = this.advance();
      const right = this.parseNot();
      left = { type: 'BinaryExpr', op: 'and', left, right, line: op.line };
    }
    return left;
  }

  private parseNot(): ExprNode {
    if (this.peek().kind === 'KEYWORD' && this.peek().value === 'not') {
      const op = this.advance();
      return { type: 'UnaryExpr', op: 'not', arg: this.parseNot(), line: op.line };
    }
    return this.parseComparison();
  }

  private parseComparison(): ExprNode {
    let left = this.parseAdditive();
    const cmpOps = new Set<BinaryOp>(['==', '!=', '<', '<=', '>', '>=']);
    while (this.peek().kind === 'OP' && cmpOps.has(this.peek().value as BinaryOp)) {
      const op = this.advance();
      const right = this.parseAdditive();
      left = { type: 'BinaryExpr', op: op.value as BinaryOp, left, right, line: op.line };
    }
    return left;
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    while (this.peek().kind === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance();
      const right = this.parseMultiplicative();
      left = { type: 'BinaryExpr', op: op.value as '+' | '-', left, right, line: op.line };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    while (
      this.peek().kind === 'OP' &&
      (this.peek().value === '*' ||
        this.peek().value === '/' ||
        this.peek().value === '//' ||
        this.peek().value === '%')
    ) {
      const op = this.advance();
      const right = this.parseUnary();
      left = {
        type: 'BinaryExpr',
        op: op.value as '*' | '/' | '//' | '%',
        left,
        right,
        line: op.line,
      };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek().kind === 'OP' && (this.peek().value === '-' || this.peek().value === '+')) {
      const op = this.advance();
      return {
        type: 'UnaryExpr',
        op: op.value as '-' | '+',
        arg: this.parseUnary(),
        line: op.line,
      };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();

    if (tok.kind === 'NUMBER') {
      this.advance();
      return { type: 'NumberLit', value: Number(tok.value), line: tok.line };
    }

    if (tok.kind === 'KEYWORD' && (tok.value === 'True' || tok.value === 'False')) {
      this.advance();
      return { type: 'BoolLit', value: tok.value === 'True', line: tok.line };
    }

    if (tok.kind === 'LPAREN') {
      this.advance();
      const expr = this.parseExpression();
      this.expect('RPAREN', 'Faltou fechar o parêntese ")".');
      return expr;
    }

    if (tok.kind === 'IDENT') {
      this.advance();
      if (this.match('LPAREN')) {
        const args: ExprNode[] = [];
        if (this.peek().kind !== 'RPAREN') {
          while (true) {
            args.push(this.parseExpression());
            if (!this.match('COMMA')) break;
          }
        }
        this.expect('RPAREN', `Faltou fechar ")" na chamada de "${tok.value}(...)".`);
        return { type: 'CallExpr', callee: tok.value, args, line: tok.line };
      }
      return { type: 'IdentExpr', name: tok.value, line: tok.line };
    }

    if (tok.kind === 'NEWLINE' || tok.kind === 'EOF') {
      throw new PythonCompileError(tok.line, 'Expressão incompleta no final da linha.');
    }

    throw new PythonCompileError(tok.line, `Não entendi "${tok.value}" nesta posição.`);
  }
}

export function parsePythonSource(source: string): ProgramNode {
  const tokens = tokenizePythonSource(source);
  const parser = new PythonParser(tokens);
  return parser.parseProgram();
}
