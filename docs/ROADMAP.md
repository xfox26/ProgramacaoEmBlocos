# Roadmap Técnico e Pedagógico — Gatinho Aventureiro 3D

Este roteiro divide a construção do MVP (e a ponte para o pós-MVP 360°) em **etapas pequenas, lógicas e testáveis**. Cada subpasso tem entregas claras e critérios de verificação antes de avançarmos.

---

## Etapa 0 — Fundação, Controle, Ferramentas e Contratos Base ✅
**Objetivo:** Preparar o repositório, instalar dependências, registrar decisões e definir os contratos TypeScript puros antes de escrever qualquer lógica de jogo.

- **0.1 Configuração e Toolchain:** `.gitignore`, `package.json`, `tsconfig.json` (`strict: true`), `vite.config.ts`, `vitest.config.ts`, `index.html` (`pt-BR`).
- **0.2 Dependências instaladas:** `react`, `react-dom`, `blockly`, `three`, `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@types/react`, `@types/react-dom`, `@types/three`, `@types/node`.
- **0.3 Documentação e Controle:** `README.md`, `TASKS.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/LEVEL_SCHEMA.md`.
- **0.4 Contratos base (`src/types/`):** `actions.ts`, `level.ts`, `execution.ts`, `index.ts`, além de `src/styles/` e casca mínima `src/app/App.tsx`.
- **Critério de Pronto:** `npm run typecheck`, `npm test` e `npm run build` passam com código `0`.

---

## Etapa 1 — Layout Dividido, Blockly (PT-BR) e Painel Python (Inglês)

### 1.1 Casca da Interface (`src/ui/`)
- Criar `SplitLayout.tsx` (painel esquerdo Blockly + painel direito 3D + barra superior + divisória responsiva).
- Criar `LevelHeader.tsx` (título da fase, contador ao vivo `Blocos: X / Y ⭐`, botão 💡 *Dica*, seletor de fases).
- Criar `Toolbar.tsx` (botões *Executar*, *Passo a Passo*, *Parar / Resetar*, seletor de *Velocidade*: Lento / Normal / Rápido, botão de *Mudo* e toggle do painel Python).
- Criar `PythonPanel.tsx` (recolhível, linhas numeradas, colorização sintática leve sem Monaco, destaque da(s) linha(s) ativa(s) com *auto-scroll* e suporte a *hover* para destaque reverso no Blockly).

### 1.2 Editor Visual Blockly (`src/blockly/`)
- Configurar `BlocklyController.ts` com renderizador **`Zelos`** (estilo Scratch), tradução `blockly/msg/pt-br`, redimensionamento automático com `ResizeObserver` e método `dispose()`.
- Criar bloco chapéu fixo (`startBlock.ts`): **`Quando clicar em Executar`** (não deletável) + habilitação da regra `disableOrphans` (blocos soltos ficam visualmente esmaecidos e não são compilados).
- Criar blocos do MVP 100% em PT-BR com ícones visuais intuitivos (incluindo setas curvas `↺` e `↻`):
  - Movimento (`motionBlocks.ts`): `andar`, `virar_esquerda`, `virar_direita`.
  - Ações (`actionBlocks.ts`): `pular`, `pegar`.
  - Controle (`controlBlocks.ts`): `repita [N] vezes` (com seletor numérico simples e seguro de 1 a 20/99).
- Implementar `toolboxBuilder.ts` para exibir apenas os blocos listados em `level.pedagogy.allowedBlocks`.

### 1.3 Geradores JS/Python e Mapeamento Sincronizado (`src/blockly/generators/`)
- Implementar `javascript.ts`: gera corpo `async` chamando `await api.exec("ACTION", "blockId")` e `await api.loopTick("blockId", iter, total)` somente a partir do bloco chapéu inicial, com sanitização numérica do campo `N`.
- Implementar `python.ts`: gera código Python real com funções em inglês (`move_forward()`, `turn_left()`, `turn_right()`, `jump()`, `pick_item()`, `for i in range(N):`) instrumentado com `#@@BID:<blockId>@@`.
- Implementar `pythonMapper.ts`: extrai os marcadores e devolve `PythonProjection` (`lines` limpas + `blockToLines: Map<string, number[]>`).
- **Critério de Pronto da Etapa 1:**
  - Arrastar blocos no navegador atualiza o painel Python instantaneamente com as funções em inglês e sintaxe válida.
  - Suíte Vitest valida `pythonMapper.ts` (sequências repetidas, laços simples, laços aninhados e contagem de blocos ignorando o bloco chapéu e blocos órfãos).
  - `npm run typecheck && npm test && npm run build`.

---

## Etapa 2 — Mundo 3D (Three.js), Grade e Gatinho Aventureiro

### 2.1 Cena Base e Câmera (`src/world3d/Scene3DController.ts`)
- Configurar `WebGLRenderer` (antialias, sombras suaves, pixelRatio limitado a `2`), iluminação quente/alegre (hemisférica + direcional com sombras) e céu colorido.
- Implementar câmera isométrica otimizada por fase com botões para **girar 90°** ao redor do centro da fase (interpolação suave e limites seguros de elevação).
- Garantir `ResizeObserver` e `dispose()` completo de geometrias, materiais e renderer.

### 2.2 Construtor de Cenário Orientado a Dados (`src/world3d/LevelBuilder3D.ts`)
- Construir terrenos a partir de `GridWorldDefinition` com blocos *low-poly/voxel* coloridos, suporte a elevações (`height * elevationStep`), água animada suavemente, poças puláveis (`puddle`), árvores/pedras/arbustos decorativos.
- Renderizar coletáveis flutuantes e giratórios (peixinhos dourados `fish` / novelos `yarn`) e a caminha/portal aconchegante de chegada (`goal`) com brilho suave.

### 2.3 Rig do Gatinho Aventureiro (`src/world3d/CharacterRig.ts`)
- Modelar proceduralmente o **Gatinho Aventureiro** em estilo *voxel/low-poly* (cabeça expressiva voltada para `-Z`, orelhas pontudas, focinho/olhos brilhantes, bigodes, corpinho, quatro patinhas, rabo balançando em idle e mochilinha de aventura).
- Adicionar **seta guia brilhante no piso** logo à frente do gatinho para eliminar confusão de perspectiva esquerda/direita em 3D.

### 2.4 Animações e Partículas (`Animator3D.ts` + `ParticleEffects.ts`)
- Implementar `IAnimationPlayer` respeitando `speedMultiplier` (`0.5x`, `1x`, `2x`) e `AbortSignal`:
  - Andar com passinho saltitante (`MOVE_FORWARD`).
  - Giro suave respeitando `mesh.rotation.y = -degToRad(yawDeg)`.
  - Pulo em parábola (`JUMP`) para saltar poça/abismo ou subir degrau.
  - Animação de coleta (`PICK_ITEM`) + explosão de brilhos; ou dar de ombros com `?` quando não há item.
  - Colisão leve/divertida (`BUMP_OBSTACLE`: recuo "boing" + estrelinhas tontas girando) e queda cômica (`FALL_WATER` / `FALL_VOID`: splash de bolhas).
  - Dança/pulinhos de vitória + confetes coloridos ao chegar à caminha.
- **Critério de Pronto da Etapa 2:**
  - Cena carrega a partir de um JSON de fase sem erros WebGL, gira 90° suavemente e executa todas as animações em fluxo de demonstração/teste sem vazamento ao redimensionar ou resetar.

---

## Etapa 3 — Simulação Pura e Motor de Execução Sincronizado

### 3.1 Simulação Pura da Grade (`src/simulation/`)
- Definir `MovementStrategy.ts` (interface polimórfica que permitirá plugar `Free360MovementStrategy` no futuro).
- Implementar `GridMovementStrategy.ts` e `WorldSimulation.ts` em TS puro (zero Three.js): estado resetável, coleta de itens, verificação de vitória, detecção de colisões e quedas.
- **Testes Vitest:** cobrir todas as transições (`andar`, `virar`, `pular` poça/degrau/plano/obstáculo, `pegar` presente/ausente, `FALL_WATER`, `FALL_VOID`, `isGoalReached`).

### 3.2 Motor de Execução Assíncrona (`src/engine/`)
- Implementar `ExecutionErrors.ts` (`ExecutionCancelledError`, `InfiniteLoopError`, `ActionFailedError`).
- Implementar `StepGate.ts` para controle de **Passo a Passo (Debug)** e cancelamento instantâneo.
- Implementar `ExecutionEngine.ts`: máquina de estados (`IDLE`, `RUNNING`, `STEP_PAUSED`, `COMPLETED`, `FAILED`), `activeRunId`, `AbortController`, guarda `MAX_STEPS = 500`, emissão de `HighlightEvent` (incluindo `LoopIterationInfo` para o selo `Volta X de Y`).
- **Testes Vitest (com `IAnimationPlayer` mockado):** validar execução sequencial, laços, pausa/avanço passo a passo, cancelamento no meio de um tween ou pausa sem vazamento de estado e disparo de `InfiniteLoopError`.

### 3.3 Integração Completa (`src/app/GameSession.ts`)
- Conectar `BlocklyController` ↔ `ExecutionEngine` ↔ `WorldSimulation` ↔ `Scene3DController` ↔ `PythonPanel` / `Toolbar`.
- Implementar destaque sincronizado: bloco aceso no Blockly + linha(s) acesa(s) no Python + selo `Volta X de Y` + animação 3D rodando.
- Implementar destaque reverso (hover em linha Python destaca o bloco no Blockly).
- Implementar trava de edição durante `RUNNING` e auto-reset do mundo 3D ao editar qualquer bloco após conclusão/falha.
- **Critério de Pronto da Etapa 3:**
  - *Executar*, *Passo a Passo*, *Velocidade (0.5x / 1x / 2x)* e *Parar / Resetar* funcionam de ponta a ponta; clicar em *Resetar* a qualquer momento zera animação, destaque e posição instantaneamente.

---

## Etapa 4 — As 5 Fases do MVP, Estrelas, Dicas, Áudio e Polimento

### 4.1 Conteúdo e Validação das 5 Fases (`src/levels/`)
- Criar `level-01.json` a `level-05.json` seguindo a progressão pedagógica:
  - **Fase 1 ("Primeiros Passos"):** Sequência reta simples (`andar`) — 3 blocos ideais.
  - **Fase 2 ("A Curva do Caminho"):** Curvas desviando de árvores/pedras (`andar`, `virar_esquerda`, `virar_direita`).
  - **Fase 3 ("Pulo e Tesouro!"):** Pular poça/degrau e pegar peixinho antes da caminha (`+ pular, pegar`).
  - **Fase 4 ("A Ponte Comprida"):** Introdução ao laço (`+ repita N vezes`) — `repita 5 { andar }` = 2 blocos (3★) vs. 5 blocos manuais (2★).
  - **Fase 5 ("Volta na Praça"):** Laço com padrão composto coletando múltiplos itens — laço = 5 blocos (3★) vs. manual = 12 blocos (2★).
- Criar `levels/index.ts` com validação de integridade do schema.
- **Teste automatizado de solubilidade (Vitest):** simular a solução ideal de cada uma das 5 fases e confirmar que todas alcançam vitória com `blocksUsed <= idealBlockCount` (**3 estrelas**).

### 4.2 Sistema de Estrelas, Seleção de Fases e Feedback Amigável
- Implementar `FeedbackOverlay.tsx` (modal de vitória com 2★ ou 3★ animadas e sugestão gentil quando ganhar 2★ de tentar usar menos blocos/laços; e toast amigável para colisões/quedas com botão *Tentar de Novo*).
- Implementar `LevelSelectModal.tsx` mostrando o progresso e estrelas de cada fase.

### 4.3 Dicas Progressivas, Áudio Procedural e Persistência
- Implementar `SoundManager.ts` (Web Audio API — zero arquivos externos): som de encaixe, miado/passinho, pulo, coleta de peixinho, fanfarra de vitória e "boing/splash" cômico, com botão de **Mudo** persistido.
- Implementar `ProgressStore.ts` (`localStorage`): salva estrelas conquistadas por fase e o XML/JSON do workspace Blockly de cada fase.
- Ativar **dicas progressivas sem punição** (balão do gatinho exibido ao clicar em 💡 *Dica* ou automaticamente após 2–3 erros na mesma fase).

### 4.4 Polimento Visual e Validação Ponta a Ponta
- Revisar acessibilidade, contraste, legibilidade para 8 anos, responsividade e testes completos (`npm run typecheck`, `npm test`, `npm run build` + verificação visual no navegador).

---

## Etapa 5 — Pós-MVP (Evolução Planejada)
- **5.1 Movimentação Livre 360°:** Implementar `Free360MovementStrategy.ts` e blocos parametrizados (`andar [N] passos`, `virar [graus]°`).
- **5.2 Modo Caixa de Areia (Tartaruga 3D):** Cenário criativo livre onde o gatinho deixa um rastro luminoso no chão para desenhar estrelas e figuras geométricas usando laços.
