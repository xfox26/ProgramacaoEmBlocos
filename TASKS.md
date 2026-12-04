# Checklist de Tarefas — Gatinho Aventureiro 3D

> **Próxima tarefa imediata:** **Etapa 3.2** (`ExecutionErrors`, `StepGate` e `ExecutionEngine` com `AsyncFunction`, `RunToken`, `AbortController`, guarda `MAX_STEPS` e selo `Volta X de Y` + testes Vitest).

---

## Etapa 0 — Fundação, Controle, Ferramentas e Contratos Base
- [x] **0.1** Criar arquivos de configuração (`.gitignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`).
- [x] **0.2** Instalar bibliotecas (`react`, `react-dom`, `blockly`, `three`) e ferramentas de desenvolvimento (`vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@types/*`).
- [x] **0.3** Criar arquivos de controle e planejamento (`README.md`, `TASKS.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/LEVEL_SCHEMA.md`).
- [x] **0.4** Criar estrutura de pastas `src/`, contratos de tipos puros (`src/types/`), paleta base (`src/styles/`), casca mínima (`src/app/App.tsx`) e teste inicial (`src/types/contracts.test.ts`).
- [x] **0.5** Validar `npm run typecheck`, `npm test` e `npm run build`.

---

## Etapa 1 — Layout Dividido, Blockly (PT-BR) e Painel Python (Inglês)
- [x] **1.1** Implementar casca UI (`SplitLayout`, `LevelHeader`, `Toolbar`, `PythonPanel` recolhível).
- [x] **1.2** Implementar `BlocklyController` (`Zelos`, `pt-br`, `disableOrphans`, `dispose()`) e blocos em PT-BR (`Quando clicar em Executar`, `andar`, `virar_esquerda`, `virar_direita`, `pular`, `pegar`, `repita N vezes`) com ícones visuais.
- [x] **1.3** Implementar geradores (`javascript.ts`, `python.ts` com funções em inglês, `pythonMapper.ts`), `toolboxBuilder.ts` e testes unitários Vitest.

---

## Etapa 2 — Mundo 3D (Three.js), Grade e Gatinho Aventureiro
- [x] **2.1** Implementar `Scene3DController` (câmera isométrica + giro de 90°, iluminação, sombras, `ResizeObserver`, `dispose()`).
- [x] **2.2** Implementar `LevelBuilder3D` a partir de JSON (terreno com elevação, água, poças, obstáculos, peixinhos/novelos e caminha-portal).
- [x] **2.3** Modelar `CharacterRig` procedural do Gatinho Aventureiro + seta guia brilhante no piso.
- [x] **2.4** Implementar `Animator3D` + `ParticleEffects` (andar, girar, pular, coletar, bonk com estrelinhas, splash e confete) com suporte a `AbortSignal` e velocidade.

---

## Etapa 3 — Simulação Pura e Motor de Execução Sincronizado
- [x] **3.1** Implementar `MovementStrategy`, `GridMovementStrategy` e `WorldSimulation` em TS puro + suíte de testes Vitest.
- [ ] **3.2** Implementar `ExecutionErrors`, `StepGate` e `ExecutionEngine` (`AsyncFunction`, `RunToken`, `AbortController`, guarda `MAX_STEPS`, selo `Volta X de Y`) + testes Vitest.
- [ ] **3.3** Implementar `GameSession` conectando UI, Blockly, Engine, Simulação e Three.js (Executar, Passo a Passo, Parar/Resetar, Velocidade, destaque sincronizado e bidirecional, bloqueio durante `RUNNING` e auto-reset ao editar depois).

---

## Etapa 4 — As 5 Fases do MVP, Estrelas, Dicas, Áudio e Persistência
- [ ] **4.1** Criar `level-01.json` a `level-05.json`, validador `levels/index.ts` e teste automatizado de solubilidade (provando 3★ em todas as fases).
- [ ] **4.2** Ativar toolbox dinâmica, contador ao vivo `Blocos: X / Y ⭐`, `FeedbackOverlay` (2★/3★ e erros amigáveis) e `LevelSelectModal`.
- [ ] **4.3** Implementar dicas progressivas sem punição, `SoundManager` (Web Audio API + mudo) e `ProgressStore` (`localStorage`).
- [ ] **4.4** Realizar verificação ponta a ponta (testes automatizados, build e inspeção visual interativa no navegador).

---

## Etapa 5 — Pós-MVP (Expansão Futura)
- [ ] **5.1** Implementar `Free360MovementStrategy` e blocos parametrizados (`andar_passos`, `virar_graus`).
- [ ] **5.2** Implementar Modo Caixa de Areia 360° (Tartaruga 3D com rastro luminoso).
