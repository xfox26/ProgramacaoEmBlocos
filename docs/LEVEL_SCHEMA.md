# Especificação do Esquema JSON de Fases (`LevelDefinition`)

As fases do jogo são orientadas a dados e armazenadas em `src/levels/level-XX.json`. Esse formato permite criar novos desafios facilmente, validar todas as fases automaticamente no Vitest e evoluir do modo **Grade** (MVP) para **360° Livre** (pós-MVP).

---

## 1. Estrutura de Alto Nível

| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | Identificador único (ex.: `"level-03"`). |
| `order` | `number` | Ordem exibida no mapa de fases (`1`, `2`, `3`...). |
| `title` | `string` | Título curto em PT-BR exibido no cabeçalho. |
| `subtitle` | `string` | Objetivo amigável para a criança. |
| `hint` | `string` | Dica principal em PT-BR (usada pelo botão 💡 *Dica* e após tentativas sem sucesso). |
| `progressiveHints` | `string[]` *(opcional)* | Dicas graduais caso a criança erre mais de uma vez. |
| `movementMode` | `'grid' \| 'free360'` | Define qual `MovementStrategy` será usada na simulação. |
| `theme` | `'meadow' \| 'park' \| 'beach' \| 'night'` | Paleta visual do cenário 3D. |
| `pedagogy` | `LevelPedagogy` | Conceito ensinado, blocos liberados na toolbox e meta de estrelas. |
| `world` | `GridWorldDefinition \| Free360WorldDefinition` | Definição espacial do mapa, obstáculos, início, coletáveis e objetivo. |
| `camera` | `CameraConfig` | Posição isométrica relativa e foco inicial da câmera. |

---

## 2. Legenda e Tipos de Terreno (`movementMode: "grid"`)

No modo grade, `world.map` é uma matriz de strings onde cada caractere representa uma célula `(x, z)` e referencia uma entrada em `world.legend`:

| `type` | Descrição | Comportamento |
| :--- | :--- | :--- |
| `void` | Vazio / abismo fora da ilha | Andar para cá causa queda (`FALL_VOID`). Pode ser saltado com `pular()` se a casa `+2` for chão válido na mesma altura. |
| `water` | Rio, lago ou fosso de água | Andar para cá causa queda na água com splash (`FALL_WATER`). Pode ser saltado com `pular()` se `+2` for chão acessível. |
| `ground` | Chão transitável com elevação `height` (`0`, `1`, `2`...) | Transitável se a diferença de altura para a casa atual for `0` (ao usar `andar`), ou `+1` (ao usar `pular` para subir degrau), ou queda segura controlada caso configurado. |
| `low_obstacle` | Obstáculo baixo (`puddle`, `log`) com `jumpable: true` | Andar contra ele bloqueia ou molha as patinhas (`BUMP_OBSTACLE`); usar `pular()` salta por cima até a casa `+2`! |
| `obstacle` | Obstáculo alto (`tree`, `rock`, `bush`) | Bloqueia passagem e pulo (`BUMP_OBSTACLE` com animação cômica de "boing"). |

---

## 3. Regras de Ações no Modo Grade (Amigáveis para 8 Anos)

- **`andar` (`move_forward()`):** Move 1 casa na direção frontal (`yawDeg`), desde que a casa `+1` seja `ground` na mesma altura (`height === currentHeight`).
- **`virar_esquerda` (`turn_left()`):** Gira `-90°` no próprio eixo (`yawDeg = (yawDeg + 270) % 360`).
- **`virar_direita` (`turn_right()`):** Gira `+90°` no próprio eixo (`yawDeg = (yawDeg + 90) % 360`).
- **`pular` (`jump()`):**
  1. Se a casa `+1` for `low_obstacle` (`jumpable: true`), `water` ou `void`, **e** a casa `+2` for `ground` com `height <= currentHeight`, o gatinho salta em arco direto para `+2`.
  2. Se a casa `+1` for `ground` com `height === currentHeight + 1`, o gatinho pula para cima do degrau em `+1`.
  3. Se a casa `+1` for `ground` com a mesma altura, o gatinho dá um pulo alegre avançando para `+1` (evita punir a criança à toa).
  4. Caso contrário (ex.: árvore ou rocha alta em `+1`), bate de leve e volta ao lugar (`BUMP_OBSTACLE`).
- **`pegar` (`pick_item()`):** Coleta o item presente **na casa em que o gatinho está pisando** (`x === player.x && z === player.z`). Se não houver item ali, anima um pequeno dar de ombros com `?` (`NOTHING_TO_PICK`), sem encerrar a execução.

---

## 4. Sistema de Estrelas e Contagem de Blocos

- O bloco chapéu fixo (`Quando clicar em Executar`) **não entra na contagem**.
- Todos os blocos conectados abaixo dele (incluindo o próprio bloco `repita` e os blocos dentro dele) somam `blocksUsed`.
- **2 estrelas (★★☆):** Concluiu a fase chegando ao objetivo `world.goal` (e pegou todos os itens obrigatórios caso `pedagogy.requireAllCollectibles` seja `true`).
- **3 estrelas (★★★):** Concluiu a fase com `blocksUsed <= pedagogy.idealBlockCount`.

---

## 5. Exemplo Completo — Fase 3 ("Pulo e Tesouro!")

```json
{
  "id": "level-03",
  "order": 3,
  "title": "Pulo e Tesouro!",
  "subtitle": "Pule a poça de água, pegue o peixinho dourado e chegue à caminha!",
  "hint": "Use o bloco Pular para passar por cima da poça e lembre de Pegar o peixinho quando estiver em cima dele.",
  "progressiveHints": [
    "Olhe para a poça na sua frente: tente usar o bloco Pular para saltar até o outro lado.",
    "Depois de pegar o peixinho, ainda falta dar mais um passo até a caminha!"
  ],
  "movementMode": "grid",
  "theme": "meadow",
  "pedagogy": {
    "concept": "acoes_extras",
    "allowedBlocks": [
      "andar",
      "virar_esquerda",
      "virar_direita",
      "pular",
      "pegar"
    ],
    "idealBlockCount": 5,
    "requireAllCollectibles": true
  },
  "world": {
    "tileSize": 1,
    "elevationStep": 0.5,
    "legend": {
      ".": { "type": "void" },
      "W": { "type": "water", "visual": "water" },
      "G": { "type": "ground", "height": 0, "visual": "grass" },
      "H": { "type": "ground", "height": 1, "visual": "grass" },
      "P": { "type": "low_obstacle", "height": 0, "visual": "puddle", "jumpable": true },
      "T": { "type": "obstacle", "height": 0, "visual": "tree" },
      "R": { "type": "obstacle", "height": 0, "visual": "rock" }
    },
    "map": [
      "WWWWWWW",
      "WTGGGTW",
      "WGGPGHW",
      "WGRGGHW",
      "WWWWWWW"
    ],
    "start": {
      "x": 1,
      "z": 2,
      "yawDeg": 90
    },
    "goal": {
      "x": 5,
      "z": 2
    },
    "collectibles": [
      {
        "id": "fish-1",
        "x": 4,
        "z": 2,
        "visual": "fish"
      }
    ]
  },
  "camera": {
    "offset": [0, 7.5, 7.5],
    "lookAtOffset": [0, 0, 0]
  }
}
```

> **Traço didático no exemplo acima:**
> Posição inicial `(1, 2)` olhando para Leste (`+X`):
> 1. `andar` → `(2, 2)`
> 2. `pular` → salta a poça `P` em `(3, 2)` e cai no chão `H` ou `G` (no exemplo final da Fase 3, alinhar altura ou usar degrau conforme desafio desejado)
> 3. `pegar` → coleta `fish-1` em `(4, 2)`
> 4. `andar` (ou `pular` para degrau) → alcança a caminha em `(5, 2)`!

---

## 6. Extensões Implementadas (Blocos A–F) e Planejadas (Etapas 10.5 e 11)

### 6.1 Metadados de Agrupamento (Implementado ✅)
- `blockGroup`: `'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'`
- `missionCode`: código exibido ao aluno (ex.: `'A.1'`, `'C.4'`, `'D.2'`).
- `progressiveHints`: padrão de **2 dicas progressivas adicionais** além de `hint` (total 3 níveis — implementado em todas as 35 missões dos Blocos A–F na Etapa 10.5.3).
- `pedagogy.concept`: padronizado em formato `snake_case` em todas as missões (validado no Vitest).
- `pedagogy.requiredBlocks` *(opcional — implementado na Etapa 10.5.3 ✅)*: lista opcional de `BlockTypeId[]` que precisam aparecer conectados na solução para atingir 3★ em fases conceituais (ex.: `nao_logico` em `E.6` e variáveis/funções/`return` no Bloco F), prevenindo "cheese" sem bloquear conclusão em 2★.

### 6.2 Elementos de Grid Implementados (Blocos B–F ✅)
- **Zonas de Depósito (`dropZones`):** `{ id, x, z, acceptedColor, visual: 'basket' | 'bed' }` — habilita mochila de 1 item e ação `soltar` (`drop_item()`).
- **Grama Alta (`tall_grass`):** tile transitável onde `esconder()` (`hide()`) oculta o gatinho da visão dos cães.
- **Cães de Guarda (`guardDogs`):** `{ id, path: Array<{ x, z, yawDeg }>, visionRange, distractTurns }` — avança 1 passo por turno de execução; `miar()` (`meow()`) vira cães próximos na direção do gatinho.
- **Caixas Móveis (`movableBoxes`):** `{ id, x, z }` — movidas por `empurrar()` / `puxar()` e bloqueiam a linha de visão dos cães.
- **Botões de Pressão e Portões (`pressurePlates` / `gates`):** manter uma caixa sobre o botão mantém o portão/ponte aberto.

### 6.3 Extensões Implementadas na Etapa 10.5.4 (Polimento 3D ✅)
- **`gates[].axis` *(opcional)*:** `'x' | 'z'` (com detecção automática pelos vizinhos caminháveis em `inferGateAxis`) para que pontes retráteis articulem sempre no eixo real de travessia.

### 6.4 Modo `free360` (Grupo 2 — Bloco G / Etapa 11 ✅)
- `cameraMode`: `'isometric' | 'third_person'` (`'isometric'` padrão no Grid; `'third_person'` padrão no 360°, com alternância rápida para `Vista de Cima`).
- `storyChapter`: `string` *(opcional — rótulo do Ato na aventura contínua, ex.: `'Ato 1 — Despertar em 3ª Pessoa'`)*.
- Quando `movementMode === "free360"`, o campo `world` usa `Free360WorldDefinition`:
  - `bounds`: `{ width, depth }` (campo centrado em `(0, 0)`, de `-width/2` a `+width/2` e `-depth/2` a `+depth/2`).
  - `start`: `{ x, y, z, yawDeg }`.
  - `goal`: `{ x, y, z, radius }` (raio generoso recomendado `>= 0.75`).
  - `drawTrail`: `boolean` *(opcional — desenha rastro luminoso contínuo no piso ao andar/deslizar)*.
  - `trailColor`: `string` *(opcional — cor hex do rastro luminoso)*.
  - `autoCollect`: `boolean` *(opcional, padrão `true` no 360° — coleta itens automaticamente ao passar pelo raio do item durante o deslocamento; `false` exige `pegar()` explícito)*.
  - `sandbox`: `boolean` *(opcional — ativa o Modo Caixa de Areia 360°, onde qualquer trajeto sem colisão conclui com celebração)*.
  - `obstacles`: lista de `{ id, x, z, radius, visual, jumpable?, height? }` (`jumpable: true` permite saltar por cima com `pular()`).
  - `collectibles`: lista de `{ id, x, y?, z, radius, visual, color? }`.

Dessa forma, o mesmo carregador de fases (`validateGridLevel` / `validateFree360Level`), `WorldSimulation` (`GridMovementStrategy` / `Free360MovementStrategy`) e `Scene3DController` suportam tanto a trilha em grade quanto a aventura contínua 360° em 3ª pessoa e o futuro Modo Hardcore.
