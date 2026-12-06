# Roadmap Técnico e Pedagógico — Gatinho Aventureiro 3D

Este roteiro organiza o projeto em **3 grandes frentes**:
1. **MVP Base (Etapas 0–4 — Concluídas ✅):** Arquitetura fundacional, Blockly PT-BR (`Zelos`), Three.js, Motor Assíncrono sincronizado e 5 primeiras fases.
2. **Categoria de Missões (Trilha Pedagógica Completa):** Organização curricular de todas as missões em Grade (Blocos A–F), 360° (Bloco G) e Modo Hardcore.
3. **Etapas Técnicas de Implementação (Etapas 5–12):** Marcos incrementais e testáveis para construir cada novo bloco de mecânicas e missões.

---

# Parte 1 — Fundação e MVP Técnico (Concluído ✅)

- **Etapa 0 — Fundação, Controle, Ferramentas e Contratos Base ✅**
- **Etapa 1 — Layout Dividido, Blockly (PT-BR) e Painel Python (Inglês) ✅**
- **Etapa 2 — Mundo 3D (Three.js), Grade e Gatinho Aventureiro ✅**
- **Etapa 3 — Simulação Pura e Motor de Execução Sincronizado ✅**
- **Etapa 4 — 5 Fases Iniciais, Estrelas, Dicas, Áudio e Persistência ✅**

---

# Parte 2 — Missões (Trilha Pedagógica)

> **Catálogo detalhado completo:** consulte [docs/MISSIONS.md](MISSIONS.md) para a lista missão por missão, títulos, conceitos e mecânicas.

| Grupo | Bloco | Qtd. Missões | Foco Pedagógico | Comandos / Conceitos Introduzidos |
| :--- | :--- | :---: | :--- | :--- |
| **Grupo 1 (Grid)** | **Bloco A** | 5 | Sequência, curvas e pulos | `andar`, `virar_esquerda`, `virar_direita`, `pular`, `pegar` |
| **Grupo 1 (Grid)** | **Bloco B** | 7 | Loops e inventário de 1 item | `repita N`, loops aninhados, `soltar` (`drop_item`), mochila visual |
| **Grupo 1 (Grid)** | **Bloco C** | 7 | Tempo, furtividade e física na grade | `esconder` (`hide`), `esperar` (`wait`), `miar` (`meow`), `empurrar`/`puxar`, grama alta, cães por turno, caixas e botão de pressão |
| **Grupo 1 (Grid)** | **Bloco D** | 5 | Rotinas / Funções simplificadas | `definir rotina [nome]` + `chamar [nome]` (`def rotina():`) |
| **Grupo 1 (Grid)** | **Bloco E** | 6 | Sensores, condicionais e `não` | `se`, `se/senão` (`if/else`), `enquanto` (`while`), `não` (`not`), `path_clear()`, `has_item_here()`, `dog_watching()` |
| **Grupo 1 (Grid)** | **Bloco F** | 5 | Variáveis e funções completas | Variáveis numéricas, incremento, `def fn(arg):`, `return` |
| **Grupo 2 (360°)** | **Bloco G** | 12 + Sandbox | Aventura 3ª pessoa, graus, *strafing* e geometria | `move_forward(n)`, `move_backward(n)`, `turn_left/right(deg)`, `strafe_left/right(n)`, `obstacle_ahead()`, câmera 3ª pessoa e rastro luminoso |
| **Grupo 3 (Hardcore)** | **Hardcore** | Todas | Python puro sem blocos | Editor de código Python + interpretador AST leve com erros em PT-BR |

---

# Parte 3 — Etapas Técnicas de Implementação (Etapas 5 a 12)

## Etapa 5 — Bloco A Completo + Agrupamento de Missões na UI ✅
- **5.1 Agrupamento por Blocos (`blockGroup`):** Campo `blockGroup` (`'A' | 'B' | ...`) e `missionCode` (`'A.1'`, `'B.4'`...) em `LevelDefinition`; `LevelSelectModal` agrupado por Bloco (A–G).
- **5.2 Novas Fases do Bloco A:** `A.3` (curvas complexas) e `A.5` (pulos múltiplos + degraus), totalizando 5 missões testadas no Vitest atingindo 3★.

## Etapa 6 — Bloco B Completo (Mochila 1 Item, Depósito por Cor e Loops Aninhados) ✅
- **6.1 Simulação de Inventário (`GridMovementStrategy`):** `dropZones` coloridas, mochila de 1 item e comando `soltar` (`DROP_ITEM` -> `drop_item()`).
- **6.2 Visual 3D de Mochila e Cestos (`CharacterRig` + `LevelBuilder3D`):** Novelo carregado na mochila e cestos coloridos no cenário 3D.
- **6.3 Novas Fases do Bloco B:** `B.3` a `B.7` concluídas e testadas (7 missões totais no Bloco B).

## Etapa 7 — Bloco C (Furtividade, Grama Alta, Cães por Turno, Miar e Caixas/Botão) ✅
- **7.1 Motor de Turnos e Entidades:** `tall_grass`, `guardDogs` determinísticos, `movableBoxes` (`empurrar`/`puxar`), `pressurePlates`, `gates`, `esconder`, `esperar` e `miar`.
- **7.2 Visuais e Animações 3D:** Cão de guarda com cone de visão, grama alta, caixa deslizante, botão de pressão e portão/ponte.
- **7.3 As 7 Missões do Bloco C:** `C.1` a `C.7` validadas no Vitest.

## Etapa 8 — Bloco D (Rotinas / Funções Simplificadas) ✅
- **8.1 Blocos Simplificados de Rotina:** `definir rotina [nome]` e `chamar [nome]` (`def nome():`).
- **8.2 As 5 Missões do Bloco D:** `D.1` a `D.5` validadas no Vitest.

## Etapa 9 — Bloco E (Sensores e Condicionais) ✅
- **9.1 Blocos e Sensores:** `se`, `se/senão`, `repita até chegar na caminha` (`while not at_goal():`) e sensores `path_clear()`, `has_item_here()`, `dog_watching()`.
- **9.2 As 4 Missões do Bloco E:** `E.1` a `E.4` validadas no Vitest.

## Etapa 10 — Bloco F (Variáveis e Funções com Argumentos e Retorno) ✅
- **10.1 Variáveis e Funções Parametrizadas:** `definir`, `mudar`, `ler`, `soma_num`, `repita_expr`, `definir função` (1 e 2 args), `chamar` e `retornar`.
- **10.2 As 5 Missões do Bloco F:** `F.1` a `F.5` validadas no Vitest.

---

## Etapa 10.5 — Revisão Geral, Estabilização, Layout, Pedagogia e Polimento 3D ✅
> **Diagnóstico completo:** consulte [docs/REVISAO_GERAL.md](REVISAO_GERAL.md) para a lista detalhada de itens `C-01..C-12`, `L-01..L-08`, ajustes pedagógicos e `V-01..V-08`.

- **10.5.1 Estabilização de Código, Motor e Simulação (`C-01`–`C-12`) ✅:**
  - Travar toolbox/flyout durante `RUNNING`/`STEP_PAUSED` (ADR-003); adicionar guarda `MAX_STEPS` em `chamar_funcao_ret` e `loopTick`.
  - Corrigir re-disparo de `lastResult` em `App.tsx` (callback dedicado `onComplete` e remoção de `setState` dentro de updater).
  - Corrigir defaults duplicados em `definir_funcao_2`, descarte de geometria compartilhada e `orbitCenter` em `ParticleEffects`, alerta individual por cão + frustum dinâmico de sombra + snapshot inicial unificado em `Scene3DController`.
  - Alinhar validações de altura/cão em `handleJump`/`handlePull`, `requireAllCollectibles` com `dropZones` e contagem de `distractTurns` em `GridMovementStrategy`.
  - Melhorar geração Python (variáveis `i, j, k` em loops aninhados, normalização NFD + palavras reservadas em `sanitizeRoutineName`, operadores no `pythonTokenizer`) e configurar code-splitting no Vite.
- **10.5.2 Layout Desktop, Responsivo (Tablet/Mobile) e Toolbox Categorizada (`L-01`–`L-08`) ✅:**
  - Migrar fases com muitos blocos/blocos largos para **toolbox categorizada recolhível + shadow blocks** (eliminando o estouro de 500px do flyout em `F.4` e `D.5`, ADR-015).
  - Remover truncamento prematuro do subtítulo (`LevelHeader`), compactar `topBar`, implementar **abas móveis (`Blocos` / `3D` / `Python`) com auto-switch ao executar** abaixo de `900px` e ajuste automático da câmera 3D por `aspect` (ADR-016).
  - Polir `LevelSelectModal` (7 abas sem quebra órfã, progresso de estrelas por bloco/total, scroll interno), adicionar divisor vertical no `PythonPanel` e HUD leve no palco 3D (`StageHud` + botão Limpar Blocos + atalhos de teclado).
- **10.5.3 Refinamento Pedagógico e Curricular dos Blocos A–F ✅:**
  - Adicionados `progressiveHints` (3 níveis totais) em todas as 35 missões dos Blocos A–F e padronizado `pedagogy.concept` em `snake_case`.
  - Suavizados os picos em `A.3` (11→9), `B.4` (12→10), `C.6` (24→15), `D.5` (27→19) e `F.4` (23→17); renomeada `B.6` para `"Contorno da Ilha"`.
  - Implementado `pedagogy.requiredBlocks` com feedback amigável para 3★ e redesenhadas `F.1`, `F.3` (14 vs. 16+ blocos) e `F.5` contra soluções sem o conceito-alvo.
  - Expandido o **Bloco E** de 4 para **6 missões** (ordenando `se` antes de `se/senão`, nova `E.5` multi-sensor e nova `E.6` com operador lógico `🚫 não` / `not`).
- **10.5.4 Polimento de Assets 3D, Clareza Visual e Performance (`V-01`–`V-08`) ✅:**
  - Presets de céu, fog e iluminação por tema (`themePresets.ts` incluindo `night` legível com céu índigo/estrelas e `beach` vibrante, ADR-017).
  - Eliminadas frestas verticais no piso/água (com plano marinho sob a ilha) e adicionada faixa clara nos degraus elevados.
  - Silhuetas distintas para **cestos quadrados trançados** (com item real depositado) vs. **caminha objetivo redonda com travesseiro, orelhinhas de gato e estrela dourada**.
  - Cone de visão dos cães com bordas luminosas elevadas sobre grama alta + feixe visual, cor lilás na distração e indicador de próximo turno (`nextYawDeg`); ponte retrátil auto-orientada (`inferGateAxis`) + cabo luminoso ligando botão ↔ portão.
  - Bigodinhos, lenço, contraste escuro na seta guia e agachamento natural no gatinho; ondas sonoras concêntricas no `miar()`, poeirinha tátil ao pousar/arrastar caixas e cache compartilhado de geometrias/materiais sem sombras na grama rasa.
- **Critério de Pronto:** Zero bugs P0/P1 abertos, layout e cenas 3D validados no navegador em `1280×800`, `820×700` e `390×844` (`A.1`, `B.4`, `C.2`, `C.7`, `D.3`, `E.6`, `F.4`), todas as 35 missões A–F com 3 dicas progressivas e 100% testadas no Vitest (15 suítes / 106 testes).

---

## Etapa 11 — Grupo 2: Missões 360° em Graus + Câmera em 3ª Pessoa *(A Grande Jornada 360° — ADR-018)* ✅
- **11.1 Motor Contínuo (`Free360MovementStrategy`), Câmera 3ª Pessoa e Rastro 3D ✅:**
  - Movimentação contínua `(x, y, z, yawDeg)` com suporte a `MOVE_FORWARD(n)`, `MOVE_BACKWARD(n)`, `STRAFE_LEFT(n)`, `STRAFE_RIGHT(n)`, `TURN_LEFT/RIGHT(deg)`, `JUMP(n)` e sensor `OBSTACLE_AHEAD`.
  - Colisão e coleta varridas (segmento vs. círculo), `Free360Builder3D` com régua de 1 unidade no piso e anéis de raio visuais, `TrailRenderer3D` (rastro luminoso) e câmera em 3ª pessoa seguindo o gatinho com alternância `🎥 3ª Pessoa ↔ 🗺️ Vista de Cima`.
- **11.2 Blocos 360° no Blockly e Geradores JS/Python ✅:**
  - Novos blocos parametrizados (`andar_passos`, `recuar_passos`, `virar_esquerda_graus`, `virar_direita_graus` com presets + versão expressão, `passo_lateral_esq`, `passo_lateral_dir`, `sensor_obstaculo_frente`) + categoria/shadow blocks e geradores JS/Python testados no Vitest.
- **11.3 Atos 1 e 2 (`G.1`–`G.6`) + Bússola no HUD ✅:**
  - Missões `G.1` a `G.6` (3ª pessoa, `90°`, *strafing*, `45°`/`135°`, quadrado `90°` e triângulo `120°` com rastro), indicador `🧭 Ângulo` no `StageHud`, botão de alternância de câmera na UI e testes de solubilidade 3★.
- **11.4 Atos 3 e 4 (`G.7`–`G.12`) + Caixa de Areia 360° ✅:**
  - Missões `G.7` a `G.12` (sensor + *strafe*, curvas livres com `pegar`, rotina 3D, estrela `144°`, função parametrizada de polígonos e Grande Final) + Modo Caixa de Areia 360° (`sandbox: true`), 18 suítes / 138 testes Vitest e verificação visual em desktop (`1280×800`) e mobile (`390×844`) com 0 erros de console.

## Etapa 12 — Grupo 3: Modo Hardcore (Somente Código Python — ADR-019) ✅
- **12.1 Interpretador AST de Subconjunto Python (`src/pythonRuntime/`) ✅:**
  - Parser + avaliador AST em TypeScript puro (0 KB externo) suportando `def`, `return`, `for i in range(...)`, `while`, `if/elif/else`, variáveis numéricas/booleanas e chamadas das ações/sensores do jogo.
  - Emite erros didáticos de sintaxe/indentação em PT-BR com número de linha e executa direto sobre `ExecutionEngine` (`StepGate`, `AbortController`, destaque da linha ativa).
- **12.2 Editor de Código + Progressão Hardcore ✅:**
  - Editor Python interativo (`PythonEditorPane`) com colorização em tempo real, numeração de linhas, destaque da linha ativa/erro, auto-indentação (`Tab`/`Enter`), guia rápido clicável de comandos por missão, alternância `🧩 Blocos ↔ 🔥 Hardcore`, medalhas separadas no `ProgressStore` e verificação visual em desktop (`1280×800`) e mobile (`390×844`) com 0 erros de console.
