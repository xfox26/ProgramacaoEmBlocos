export interface ProgramNode {
  type: 'Program';
  body: StmtNode[];
}

export type StmtNode =
  | { type: 'ExprStmt'; expr: ExprNode; line: number }
  | { type: 'AssignStmt'; name: string; op: '=' | '+=' | '-=' | '*='; value: ExprNode; line: number }
  | { type: 'IfStmt'; branches: Array<{ test: ExprNode; body: StmtNode[]; line: number }>; elseBody: StmtNode[]; line: number }
  | { type: 'WhileStmt'; test: ExprNode; body: StmtNode[]; line: number }
  | {
      type: 'ForRangeStmt';
      target: string;
      args: ExprNode[];
      body: StmtNode[];
      line: number;
    }
  | { type: 'DefStmt'; name: string; params: string[]; body: StmtNode[]; line: number }
  | { type: 'ReturnStmt'; value: ExprNode | null; line: number }
  | { type: 'PassStmt'; line: number }
  | { type: 'BreakStmt'; line: number }
  | { type: 'ContinueStmt'; line: number };

export type BinaryOp =
  | '+'
  | '-'
  | '*'
  | '/'
  | '//'
  | '%'
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'and'
  | 'or';

export type UnaryOp = '-' | '+' | 'not';

export type ExprNode =
  | { type: 'NumberLit'; value: number; line: number }
  | { type: 'BoolLit'; value: boolean; line: number }
  | { type: 'IdentExpr'; name: string; line: number }
  | { type: 'UnaryExpr'; op: UnaryOp; arg: ExprNode; line: number }
  | { type: 'BinaryExpr'; op: BinaryOp; left: ExprNode; right: ExprNode; line: number }
  | { type: 'CallExpr'; callee: string; args: ExprNode[]; line: number };
