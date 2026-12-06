# Checklist de Tarefas — Gatinho Aventureiro 3D

> **Status do Grupo 1 — Grid (Etapas 0 a 10.5):** **Concluído e Polido (35 missões A–F ✅)!**
> **Status do Grupo 2 — Mundo 360° em 3ª Pessoa (Etapa 11):** **Concluído e Validado (12 missões G.1–G.12 em 4 Atos + Caixa de Areia 360° ✅)!**
> **Próxima tarefa imediata (Etapa 12.1):** Grupo 3 — Modo Hardcore (Somente Código Python): interpretador/transpilador AST de subconjunto Python em TS puro + execução passo a passo no `ExecutionEngine`.
> **Catálogo completo de missões:** [docs/MISSIONS.md](docs/MISSIONS.md).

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
- [x] **3.2** Implementar `ExecutionErrors`, `StepGate` e `ExecutionEngine` (`AsyncFunction`, `RunToken`, `AbortController`, guarda `MAX_STEPS`, selo `Volta X de Y`) + testes Vitest.
- [x] **3.3** Implementar `GameSession` conectando UI, Blockly, Engine, Simulação e Three.js (Executar, Passo a Passo, Parar/Resetar, Velocidade, destaque sincronizado e bidirecional, bloqueio durante `RUNNING` e auto-reset ao editar depois).

---

## Etapa 4 — As 5 Fases Iniciais do MVP, Estrelas, Dicas, Áudio e Persistência
- [x] **4.1** Criar `level-01.json` a `level-05.json`, validador `levels/index.ts` e teste automatizado de solubilidade (provando 3★ em todas as fases).
- [x] **4.2** Ativar toolbox dinâmica, contador ao vivo `Blocos: X / Y ⭐`, `FeedbackOverlay` (2★/3★ e erros amigáveis) e `LevelSelectModal`.
- [x] **4.3** Implementar dicas progressivas sem punição, `SoundManager` (Web Audio API + mudo) e `ProgressStore` (`localStorage`).
- [x] **4.4** Realizar verificação ponta a ponta (testes automatizados, build e inspeção visual interativa no navegador).

---

## Etapa 5 — Bloco A Completo + Agrupamento de Missões
- [x] **5.1** Adicionar `blockGroup` / `missionCode` ao esquema de fases e agrupar o `LevelSelectModal` por blocos (A–F, 360°, Hardcore).
- [x] **5.2** Criar missões `A.3` (curvas complexas) e `A.5` (pulos complexos) e validar todo o Bloco A (5 missões) no Vitest.

## Etapa 6 — Bloco B Completo (Loops, Mochila 1 Item e Depósito por Cor)
- [x] **6.1** Implementar `soltar` (`drop_item()`), `dropZones` coloridas e capacidade de 1 item na mochila em `GridMovementStrategy`.
- [x] **6.2** Renderizar item na mochila 3D do gatinho + cestos coloridos em `LevelBuilder3D` / `CharacterRig`.
- [x] **6.3** Criar missões `B.3` a `B.7` (mantendo `B.1` Ponte Comprida e `B.2` Volta na Praça) + testes de solubilidade 3★.

## Etapa 7 — Bloco C (Tempo, Furtividade, Distração e Objetos Móveis)
- [x] **7.1** Implementar `tall_grass`, `guardDogs` determinísticos por turno, `movableBoxes` (`empurrar`/`puxar`), `pressurePlates`/`gates`, `esconder`, `esperar` e `miar`.
- [x] **7.2** Modelar e animar no 3D: grama alta, cão de guarda com cone de visão, caixa deslizante, botão de pressão e portão.
- [x] **7.3** Criar missões `C.1` a `C.7` + suíte Vitest (incluindo detecção e bloqueio de visão).

## Etapa 8 — Bloco D (Rotinas / Funções Simplificadas)
- [x] **8.1** Implementar blocos simplificados `definir rotina [nome]` + `chamar [nome]` no Blockly e geradores JS/Python (`def nome():`).
- [x] **8.2** Criar missões `D.1` a `D.5` + testes de solubilidade 3★.

## Etapa 9 — Bloco E (Sensores e Condicionais)
- [x] **9.1** Implementar sensores (`path_clear()`, `has_item_here()`, `dog_watching()`) e blocos `se/senão` + `enquanto` (`while not at_goal()`).
- [x] **9.2** Criar missões `E.1` a `E.4` + testes de solubilidade 3★.

## Etapa 10 — Bloco F (Variáveis e Funções com Argumentos e Retorno)
- [x] **10.1** Implementar variáveis numéricas simplificadas, funções com argumentos (`def fn(arg):`) e `return` no Blockly + geradores.
- [x] **10.2** Criar missões `F.1` a `F.5` + testes de solubilidade 3★.

---

## Etapa 10.5 — Revisão Geral, Estabilização, Layout, Pedagogia e Polimento 3D
> Detalhamento técnico completo em [docs/REVISAO_GERAL.md](docs/REVISAO_GERAL.md).
- [x] **10.5.1** **Código e Bugs (`C-01`–`C-12`):** travar toolbox/flyout em `RUNNING`/`STEP_PAUSED`; guarda `MAX_STEPS` em `chamar_funcao_ret` e `loopTick`; corrigir re-disparo de `lastResult` e updater impuro em `App.tsx`; defaults distintos em `definir_funcao_2`; corrigir descarte de geometria e `orbitCenter` em `ParticleEffects`; alerta individual por cão, frustum de sombra dinâmico e snapshot inicial em `Scene3DController`; alinhar `handleJump`/`handlePull`/`isGoalReached`/`distractTurns` em `GridMovementStrategy`; melhorar gerador/tokenizer Python e code-splitting no Vite + testes Vitest.
- [x] **10.5.2** **Layout Desktop e Responsivo (`L-01`–`L-08`):** toolbox categorizada recolhível + shadow blocks (ADR-015) corrigindo estouro do flyout em `D.5`/`F.4`; remover truncamento do subtítulo no `LevelHeader`; barra compacta e abas móveis (`Blocos` / `3D` / `Python`) com auto-switch ao executar e câmera adaptativa por `aspect` (ADR-016); polir `LevelSelectModal` (7 abas + progresso de estrelas), divisor vertical do `PythonPanel`, `StageHud`, botão Limpar Blocos e atalhos de teclado.
- [x] **10.5.3** **Refinamento Pedagógico (Blocos A–F):** adicionar `progressiveHints` nas 16 fases dos Blocos C, D e E; suavizar picos lineares (`A.3`, `B.4`, `C.6`, `D.5`, `F.4`); alinhar `B.6` (`Contorno da Ilha`) e padronizar `pedagogy.concept`; redesenhar `F.1`/`F.3`/`F.5` com suporte a `pedagogy.requiredBlocks` contra soluções sem o conceito-alvo; expandir Bloco E para 6 missões (reordenando `se` antes de `se/senão`, `E.5` multi-sensor e `E.6` com `nao_logico`) e validar tudo no Vitest.
- [x] **10.5.4** **Assets 3D, Clareza Visual e Performance (`V-01`–`V-08`):** presets de céu/fog/luz por tema (`meadow`, `park`, `beach`, `night` — ADR-017); eliminar frestas no piso/água e destacar degraus; diferenciar cestos quadrados trançados vs. caminha objetivo; melhorar cone de visão dos cães + cor lilás na distração + preview de próximo turno; auto-orientar pontes retráteis e conectar visualmente botão ↔ portão; adicionar bigodes/contraste na seta guia do gatinho, ondas sonoras concêntricas e cache/reuso de geometrias e materiais + verificação visual em desktop e mobile.

---

## Etapa 11 — Grupo 2: Missões 360° em Graus + Câmera em 3ª Pessoa (ADR-018)
- [x] **11.1** Implementar `Free360MovementStrategy` (colisão/coleta varrida, *strafing*, graus, `OBSTACLE_AHEAD`), encaminhamento de parâmetros no `ExecutionEngine`, `Free360Builder3D` (régua no piso + anéis de raio), `TrailRenderer3D` (rastro luminoso) e câmera 3ª pessoa com alternância `Vista de Cima` + testes Vitest.
- [x] **11.2** Implementar novos blocos 360° (`andar_passos`, `recuar_passos`, `virar_*_graus` com presets e expressão, `passo_lateral_*`, `sensor_obstaculo_frente`) + geradores JS/Python e testes Vitest.
- [x] **11.3** Criar missões `G.1` a `G.6` (Atos 1 e 2: 3ª pessoa, `90°`, *strafing*, `45°`, quadrado e triângulo com rastro), indicador `🧭 Ângulo` no `StageHud` e botão de alternância de câmera + validação Vitest.
- [x] **11.4** Criar missões `G.7` a `G.12` (Atos 3 e 4: sensor + *strafe*, coleta, rotina 3D, estrela `144°`, função parametrizada e Grande Final) + Modo Caixa de Areia 360° + verificação visual.

## Etapa 12 — Grupo 3: Modo Hardcore (Somente Código Python)
- [ ] **12.1** Implementar interpretador/transpilador AST de subconjunto Python em TS puro (erros didáticos em PT-BR + passo a passo por linha no `ExecutionEngine`).
- [ ] **12.2** Implementar editor Python interativo no painel esquerdo, toggle de Modo Hardcore e medalhas separadas no `ProgressStore`.
