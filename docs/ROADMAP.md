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
| **Grupo 1 (Grid)** | **Bloco E** | 4 | Sensores e condicionais | `se/senão` (`if/else`), `enquanto` (`while`), `path_clear()`, `has_item_here()`, `dog_watching()` |
| **Grupo 1 (Grid)** | **Bloco F** | 5 | Variáveis e funções completas | Variáveis numéricas, incremento, `def fn(arg):`, `return` |
| **Grupo 2 (360°)** | **Bloco G** | 6 | Movimentação em graus + 3ª pessoa | `move_forward(n)`, `turn_left(deg)`, `turn_right(deg)`, câmera 3ª pessoa, rastro luminoso |
| **Grupo 3 (Hardcore)** | **Hardcore** | Todas | Python puro sem blocos | Editor de código Python + interpretador AST leve com erros em PT-BR |

---

# Parte 3 — Etapas Técnicas de Implementação (Etapas 5 a 12)

## Etapa 5 — Bloco A Completo + Agrupamento de Missões na UI
- **5.1 Agrupamento por Blocos (`blockGroup`):** Adicionar campo `blockGroup` (`'A' | 'B' | ...`) e `missionCode` (`'A.1'`, `'B.4'`...) em `LevelDefinition`; atualizar `LevelSelectModal` para exibir abas/seções por Bloco (A, B, C, D, E, F, 360°, Hardcore).
- **5.2 Novas Fases do Bloco A:** Criar `A.3` (curvas mais complexas) e `A.5` (pulos múltiplos + degraus), reordenando `level-01`..`level-03` para `A.1`, `A.2`, `A.4` sem quebrar progresso salvo.
- **Critério de Pronto:** Bloco A com 5 missões jogáveis e 100% testadas no Vitest atingindo 3★.

## Etapa 6 — Bloco B Completo (Mochila 1 Item, Depósito por Cor e Loops Aninhados)
- **6.1 Simulação de Inventário (`GridMovementStrategy`):** Suportar `dropZones` coloridas (azul/amarelo/etc.), capacidade máxima de 1 item na mochila nas fases com depósito, novo comando `soltar` (`DROP_ITEM` -> `drop_item()`) e validação de entrega no local correto.
- **6.2 Visual 3D de Mochila e Cestos (`CharacterRig` + `LevelBuilder3D`):** Exibir o novelo carregado sobre a mochila do gatinho e construir cestos/caminhas coloridas de depósito no cenário 3D.
- **6.3 Novas Fases do Bloco B:** Criar `B.3` (loop + pulo + item), `B.4` (pegar/soltar por cor sem loop), `B.5` (pegar/soltar + loop), `B.6` (loop aninhado) e `B.7` (loop aninhado + entrega por cor), mantendo `A Ponte Comprida` como `B.1` e `Volta na Praça` como `B.2`.
- **Critério de Pronto:** Todas as 7 missões do Bloco B validadas no Vitest (3★) e visualizadas em 3D.

## Etapa 7 — Bloco C (Furtividade, Grama Alta, Cães por Turno, Miar e Caixas/Botão)
- **7.1 Motor de Turnos e Entidades (`GridMovementStrategy` + `ExecutionEngine`):**
  - Adicionar `tall_grass` (permite atravessar e esconder), `guardDogs` com padrão determinístico por turno + detecção por cone/linha de visão (bloqueada por obstáculos e caixas), `movableBoxes` (`empurrar`/`puxar`), `pressurePlates` e `gates`.
  - Novos comandos: `esconder` (`HIDE` -> `hide()`), `esperar` (`WAIT` -> `wait()`), `miar` (`MEOW` -> `meow()`), `empurrar` (`PUSH` -> `push()`), `puxar` (`PULL` -> `pull()`).
- **7.2 Visuais e Animações 3D (`world3d/`):**
  - Modelar cão de guarda *low-poly* com cone luminoso de visão no piso, grama alta balançando, caixa de papelão deslizante, botão de pressão e portão/ponte animada.
  - Animar o gatinho abaixando na grama alta, miando com onda sonora, empurrando/puxando a caixa e cão reagindo ao miado ou detecção.
- **7.3 As 7 Missões do Bloco C:** Criar `C.1` a `C.7` com testes automatizados no Vitest (incluindo testes negativos provando que ser visto pelo cão falha quando não está escondido/bloqueado).

## Etapa 8 — Bloco D (Rotinas / Funções Simplificadas)
- **8.1 Blocos Simplificados de Rotina (`src/blockly/`):** Criar bloco `definir rotina [nome]` (chapéu secundário com dropdown/texto amigável) e bloco `chamar [nome]`, gerando `async function __fn_nome()` no JS e `def nome():` no Python (com mapeamento de linhas para o bloco chamado e definição!).
- **8.2 As 5 Missões do Bloco D:** Criar `D.1` a `D.5` com contagem de blocos justa incentivando o reuso das rotinas para ganhar 3★ e testes Vitest.

## Etapa 9 — Bloco E (Sensores e Condicionais)
- **9.1 Blocos e Sensores (`src/blockly/` + `GridMovementStrategy`):** Criar blocos `se ... faça`, `se ... faça ... senão`, `repita até chegar na caminha` (`while not at_goal():`) e sensores `path_clear()`, `has_item_here()`, `dog_watching()`.
- **9.2 As 4 Missões do Bloco E:** Criar `E.1` a `E.4` com validação no Vitest.

## Etapa 10 — Bloco F (Variáveis e Funções com Argumentos e Retorno)
- **10.1 Variáveis e Funções Parametrizadas (`src/blockly/`):** Blocos simplificados para `definir [var] = [valor]`, `somar [n] em [var]`, `definir função [nome]([arg])`, `retornar [expr]` e uso de variáveis no `repita [var] vezes`, gerando Python real legível.
- **10.2 As 5 Missões do Bloco F:** Criar `F.1` a `F.5` (contador, espiral crescente, pontes sob medida, correio parametrizado e função com retorno) com testes Vitest.

## Etapa 11 — Grupo 2: Missões 360° em Graus + Câmera em 3ª Pessoa
- **11.1 `Free360MovementStrategy` e `ThirdPersonFollowCamera`:** Movimentação contínua `(x, y, z, yawDeg)`, colisão círculo/AABB, câmera em 3ª pessoa seguindo atrás do gatinho (com botão de espiar de cima) e rastro luminoso no chão (`drawTrail`).
- **11.2 Blocos Parametrizados e Bloco G (6 missões):** `andar [N] passos`, `virar à esquerda [G]°`, `virar à direita [G]°`, missões `G.1` a `G.6` (ângulos, polígonos e estrela) + Modo Caixa de Areia criativo.

## Etapa 12 — Grupo 3: Modo Hardcore (Somente Código Python)
- **12.1 Interpretador AST de Subconjunto Python (`src/pythonRuntime/`):**
  - Parser + avaliador AST em TypeScript puro (0 KB externo) suportando `def`, `return`, `for i in range(...)`, `while`, `if/elif/else`, variáveis numéricas/booleanas e chamadas das ações/sensores do jogo.
  - Emite erros didáticos de sintaxe/indentação em PT-BR com número de linha e executa direto sobre `ExecutionEngine` (`StepGate`, `AbortController`, destaque da linha ativa).
- **12.2 Editor de Código + Progressão Hardcore:** Alternar painel esquerdo entre *Blocos* e *Modo Hardcore (Python Puro)*, salvar estrelas separadas por modo no `ProgressStore` e validar todas as missões via suíte Vitest.
