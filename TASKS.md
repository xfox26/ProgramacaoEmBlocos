# Checklist de Tarefas — Gatinho Aventureiro 3D

> **Status do MVP (Etapas 0 a 4):** **Concluído e verificado!**
> **Próxima tarefa imediata (Etapa 7.1):** Implementar `tall_grass`, `guardDogs` determinísticos por turno, `movableBoxes` (`empurrar`/`puxar`), `pressurePlates`/`gates`, `esconder`, `esperar` e `miar`.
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
- [ ] **7.1** Implementar `tall_grass`, `guardDogs` determinísticos por turno, `movableBoxes` (`empurrar`/`puxar`), `pressurePlates`/`gates`, `esconder`, `esperar` e `miar`.
- [ ] **7.2** Modelar e animar no 3D: grama alta, cão de guarda com cone de visão, caixa deslizante, botão de pressão e portão.
- [ ] **7.3** Criar missões `C.1` a `C.7` + suíte Vitest (incluindo detecção e bloqueio de visão).

## Etapa 8 — Bloco D (Rotinas / Funções Simplificadas)
- [ ] **8.1** Implementar blocos simplificados `definir rotina [nome]` + `chamar [nome]` no Blockly e geradores JS/Python (`def nome():`).
- [ ] **8.2** Criar missões `D.1` a `D.5` + testes de solubilidade 3★.

## Etapa 9 — Bloco E (Sensores e Condicionais)
- [ ] **9.1** Implementar sensores (`path_clear()`, `has_item_here()`, `dog_watching()`) e blocos `se/senão` + `enquanto` (`while not at_goal()`).
- [ ] **9.2** Criar missões `E.1` a `E.4` + testes de solubilidade 3★.

## Etapa 10 — Bloco F (Variáveis e Funções com Argumentos e Retorno)
- [ ] **10.1** Implementar variáveis numéricas simplificadas, funções com argumentos (`def fn(arg):`) e `return` no Blockly + geradores.
- [ ] **10.2** Criar missões `F.1` a `F.5` + testes de solubilidade 3★.

## Etapa 11 — Grupo 2: Missões 360° em Graus + Câmera em 3ª Pessoa
- [ ] **11.1** Implementar `Free360MovementStrategy`, câmera em 3ª pessoa seguindo o gatinho e rastro luminoso no piso (`drawTrail`).
- [ ] **11.2** Criar blocos parametrizados (`andar [N] passos`, `virar [G]°`), missões `G.1` a `G.6` e Modo Caixa de Areia.

## Etapa 12 — Grupo 3: Modo Hardcore (Somente Código Python)
- [ ] **12.1** Implementar interpretador/transpilador AST de subconjunto Python em TS puro (erros didáticos em PT-BR + passo a passo por linha no `ExecutionEngine`).
- [ ] **12.2** Implementar editor Python interativo no painel esquerdo, toggle de Modo Hardcore e medalhas separadas no `ProgressStore`.
