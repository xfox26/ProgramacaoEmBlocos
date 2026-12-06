# Catálogo Pedagógico de Missões — Gatinho Aventureiro 3D

Este documento define a trilha completa de missões do jogo, organizada em **3 grandes grupos**:
1. **Grupo 1 — Missões em Grade (Blocos A a F):** 35 missões progressivas divididas por conceitos de lógica de programação.
2. **Grupo 2 — Missões 360° (Bloco G):** movimentação contínua por graus e câmera em 3ª pessoa.
3. **Grupo 3 — Modo Hardcore (Python Puro):** todas as missões concluídas apenas digitando código Python, sem blocos.

---

## Grupo 1 — Missões em Grade (Grid 3D)

### Bloco A — Introdução e Movimento Básico (5 missões)
*Comandos liberados progressivamente: `andar`, `virar_esquerda`, `virar_direita`, `pular`, `pegar`.*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **A.1** | Primeiros Passos | ✅ (`level-01`) | Sequência linear (`sequencia_basica`) | 3 passos em linha reta até a caminha. |
| **A.2** | A Curva do Caminho | ✅ (`level-02`) | Orientação esquerda/direita (`curvas_direcao`) | Caminho simples com curvas desviando de árvores. |
| **A.3** | Labirinto do Jardim | ✅ (`level-a3`) | Curvas compostas em perspectiva (`curvas_complexas`) | Trajeto sinuoso suavizado (9 blocos) com mudanças de direção consolidando a rotação relativa à seta guia. |
| **A.4** | Pulo e Tesouro! | ✅ (`level-03`) | Ações extras (`acoes_extras`) | Pular poça, pegar peixinho dourado e subir degrau até a caminha. |
| **A.5** | Saltos na Trilha | ✅ (`level-a5`) | Pulos múltiplos + curvas + item (`pulos_complexos`) | Sequência com duas poças, mudança de direção e subida de dois degraus seguidos. |

---

### Bloco B — Loops, Mochila (1 Item) e Depósito por Cor (7 missões)
*Novos comandos: `repita N vezes`, `soltar` (`drop_item()`).*
*Regra da Mochila: em fases com zonas de depósito (`dropZones`), o gatinho carrega **no máximo 1 item por vez**, exibido visualmente sobre sua mochilinha 3D.*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **B.1** | A Ponte Comprida | ✅ (`level-04`) | Introdução suave a laços (`introducao_lacos`) | Ponte reta de 5 casas (`repita 5 { andar }` = 2 blocos para 3★ vs. 5 blocos = 2★). |
| **B.2** | Volta na Praça | ✅ (`level-05`) | Laço com padrão composto (`laco_composto`) | Contornar a praça pegando 3 novelos com `repita 3 { ... }`. |
| **B.3** | Saltos em Série | ✅ (`level-b3`) | Laço + `pular` + `pegar` (`loop_pulo_item`) | Ponte quebrada com poças regulares e peixinhos espaçados em padrão repetitivo. |
| **B.4** | Entregas Coloridas | ✅ (`level-b4`) | Estado e capacidade `1` (`pegar_soltar_mochila`) | Sem loop (10 blocos): pegar novelo azul e soltar no cesto azul; depois pegar novelo amarelo e soltar no cesto amarelo. |
| **B.5** | Expressinho dos Novelos | ✅ (`level-b5`) | `pegar` / `soltar` + laço simples (`loop_pegar_soltar`) | 3 estações em corredor onde o gatinho pega e entrega cada novelo no cesto correspondente usando `repita`. |
| **B.6** | Contorno da Ilha | ✅ (`level-b6`) | Introdução a loop aninhado (`loop_aninhado`) | Contornar os 3 lados compridos da ilha em U usando `repita` dentro de `repita`. |
| **B.7** | Fábrica de Carinho | ✅ (`level-b7`) | Loop aninhado + `pegar` / `soltar` (`loop_aninhado_entregas`) | Coletar e entregar múltiplos novelos em pontos espelhados usando laços aninhados para alcançar 3★. |

---

### Bloco C — Tempo, Furtividade, Distração e Objetos Móveis (7 missões)
*Novos comandos: `esconder` (`hide()`), `esperar` (`wait()`), `miar` (`meow()`), `empurrar` (`push()`), `puxar` (`pull()`).*
*Novos elementos 3D: `tall_grass` (grama alta), `guard_dog` (cão de guarda por turnos com cone luminoso de visão), `movable_box` (caixa de papelão que bloqueia visão), `pressure_plate` + `gate` (botão de pressão e portão/ponte).*
*(Todas as 7 missões possuem 3 níveis de dicas progressivas e `pedagogy.concept` padronizado.)*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **C.1** | Silêncio na Grama Alta | ✅ (`level-c1`) | Furtividade e tempo por turno (`furtividade_turnos`) | Atravessar grama alta usando `esconder()` e `esperar()` enquanto 1 cão de guarda gira em ciclos determinísticos. |
| **C.2** | Olhos por Todo Lado | ✅ (`level-c2`) | Sincronização com 3 cães (`sincronizacao_caes`) | Caminho mais longo exigindo planejar turnos entre 3 cães de guarda com padrões de rotação distintos. |
| **C.3** | No Ritmo da Patrulha | ✅ (`level-c3`) | Furtividade + laço (`furtividade_com_laco`) | Corredor com moitas de grama alta espaçadas em compasso regular para cruzar usando `repita`. |
| **C.4** | Miau Misterioso | ✅ (`level-c4`) | Distração (`distracao_miar`) | Usar `miar()` para fazer o cão de guarda olhar para o outro lado por 2 turnos e passar atrás dele. |
| **C.5** | Esconde-Esconde com Caixa | ✅ (`level-c5`) | Objeto móvel bloqueando visão (`caixa_bloqueio_visao`) | Empurrar a caixa de papelão para a frente do cão de guarda, bloqueando seu cone de visão. |
| **C.6** | Armazém dos Cães | ✅ (`level-c6`) | Puzzle espacial com 2 caixas (`puzzle_multiplas_caixas`) | Empurrar a 1ª caixa para tapar o 1º cão e puxar a 2ª caixa para liberar a passagem (compactada para 15 blocos). |
| **C.7** | A Ponte do Botão | ✅ (`level-c7`) | Causa e efeito (`botao_pressao_ponte`) | Empurrar a caixa até o botão de pressão no chão para abaixar a ponte e distrair o vigia com `miar()`. |

---

### Bloco D — Rotinas / Funções Simplificadas (5 missões)
*Novos blocos simplificados para 8 anos: `definir rotina [nome]` e `chamar [nome]` (exibidos em Python como `def nome():` e `nome()`).*
*(Todas as 5 missões possuem 3 níveis de dicas progressivas.)*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **D.1** | Pulo em Dose Dupla | ✅ (`level-d1`) | Criar e chamar 1 rotina simples (`rotina_simples`) | 3 trechos iguais separados por curvas. Criar a rotina `atravessar_poca()` e chamá-la 3 vezes. |
| **D.2** | Entregador Organizado | ✅ (`level-d2`) | Encapsular tarefa longa repetida (`rotina_entregas`) | 3 pares idênticos de entrega. Criar `entregar_novelo()` deixa o principal limpo. |
| **D.3** | Escadaria no Jardim | ✅ (`level-d3`) | Rotina + laço (`rotina_com_laco`) | Degraus simétricos onde `subir_escada()` usa `repita 2` para subir e descer coletando 6 peixinhos. |
| **D.4** | Missão Dupla no Quintal | ✅ (`level-d4`) | Decomposição em 2 rotinas (`decomposicao_duas_rotinas`) | Separar o desafio em duas rotinas claras: `tapar_vigia()` e `passar_escondido()`. |
| **D.5** | O Grande Resgate Felino | ✅ (`level-d5`) | Integração total e composição (`composicao_rotinas_integracao`) | 2 rotinas aninhadas (`entregar_novelo` chamando `atravessar_poca`), caixa no botão/ponte, miado e pulo final (compactada para 19 blocos). |

---

### Bloco E — Sensores, Condicionais e Negação Lógica (6 missões)
*Novos blocos: `se [condição] faça`, `se [condição] faça ... senão`, `repita até chegar na caminha` (`while not at_goal():`), `🚫 não` (`not`).*
*Sensores: `caminho livre à frente?` (`path_clear()`), `tem item aqui?` (`has_item_here()`), `cão olhando?` (`dog_watching()`).*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **E.1** | Colheita Inteligente | ✅ (`level-e3`) | Condicional simples `se` (`condicional_se_sensor_item`) | Usar `repita 7` + `se tem item aqui? faça pegar` para coletar peixinhos esparsos em linha reta. |
| **E.2** | Caminho Seguro | ✅ (`level-e1`) | Desvio condicional `se / senão` (`condicional_se_senao_caminho`) | Corredor com curvas onde o gatinho anda quando `path_clear()` e vira à direita no `senão`. |
| **E.3** | Até a Caminha | ✅ (`level-e2`) | Laço condicional `while not at_goal()` (`laco_condicional_enquanto`) | Percorrer o caminho automaticamente até alcançar a caminha sem precisar contar passos. |
| **E.4** | Patrulha Esperta | ✅ (`level-e4`) | Sensor de perigo (`sensor_cao_olhando`) | Cruzar grama alta checando automaticamente `if dog_watching(): hide() else: move_forward()`. |
| **E.5** | Trilha dos Tesouros | ✅ (`level-e5`) | Composição de 2 sensores (`composicao_dois_sensores`) | Espiral com curvas e peixinhos esparsos combinando `has_item_here()` + `path_clear()` no mesmo laço `while`. |
| **E.6** | Guardião do Labirinto | ✅ (`level-e6`) | Operador `não` (`not`) + decisão composta (`operador_nao_decisao_composta`) | Combinar `if not path_clear(): turn_right()` com `if dog_watching(): hide() else: move_forward()` (`requiredBlocks: ["nao_logico"]`). |

---

### Bloco F — Variáveis e Funções com Argumentos e Retorno (5 missões)
*Novos blocos: `definir variável [x] = [valor]`, `mudar [x] em [+1/-1]`, `definir função [nome]([arg])`, `retornar [valor]`.*
*(Todas as 5 missões possuem `pedagogy.requiredBlocks` para garantir 3★ apenas quando o conceito-alvo é realmente aplicado.)*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **F.1** | Contador de Passos | ✅ (`level-f1`) | Variável numérica simples (`variavel_numerica_simples`) | Guardar `passos = 3` e reutilizar nos 3 trechos em zigue-zague (`requiredBlocks: definir_variavel, ler_variavel`). |
| **F.2** | Espiral dos Peixinhos | ✅ (`level-f2`) | Variável mutável (`incremento_variavel_espiral`) | Percorrer uma espiral crescente (1, 2, 3, 4 passos por lado) somando `1` em `passos` a cada curva. |
| **F.3** | Pontes Sob Medida | ✅ (`level-f3`) | Função com 1 argumento (`funcao_1_argumento`) | 3 pontes de comprimentos `2`, `3` e `4` com poça + peixinho no fim: `def atravessar(largura):` (14 blocos vs. 16+ sem função). |
| **F.4** | Correio Parametrizado | ✅ (`level-f4`) | Função com 2 argumentos (`funcao_2_argumentos_entregas`) | Entregar 2 novelos chamando `entregar(3, 4)` e `entregar(4, 2)` (compactada para 17 blocos). |
| **F.5** | O Oráculo da Caminha | ✅ (`level-f5`) | Função com retorno (`funcao_com_retorno_expressao`) | Criar `def calcular(n): return n * 2` e reutilizar o resultado para lados de `2`, `4` e `6` passos (`calcular(1)`, `calcular(2)`, `calcular(3)`). |

---

## Grupo 2 — Missões 360° em Graus e Visão em 3ª Pessoa (Bloco G — "A Grande Jornada 360°")

*Modo `movementMode: "free360"` com câmera padrão em 3ª pessoa (`cameraMode: "third_person"`) e botão de alternância para `Vista de Cima` (ADR-013 / ADR-018).*  
*Estrutura narrativa: **1 aventura linear contínua em 4 Atos (12 missões)** + **Modo Caixa de Areia 360°**.*  
*Novos comandos: `andar [N] passos` (`move_forward(n)`), `recuar [N] passos` (`move_backward(n)`), `virar à esquerda/direita [G]°` (`turn_left(deg)` / `turn_right(deg)` — com presets amigáveis nas fases iniciais e expressão livre no Ato 4), `passo lateral esq./dir. [N]` (`strafe_left(n)` / `strafe_right(n)`), `obstáculo à frente?` (`obstacle_ahead()`) + rastro luminoso no piso (`drawTrail`) e coleta automática por proximidade nas fases geométricas (`autoCollect: true`).*

### Ato 1 — Despertar em 3ª Pessoa *(Campo das Brisas)*
| Código | Título | Status | Conceito Principal | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **G.1** | Primeiro Passo em 3ª Pessoa | ✅ (`level-g1`) | Distância parametrizada + salto (`move_forward(n)`, `jump()`) | A câmera acompanha atrás do gatinho! Avançar `N` passos de uma vez e pular um tronco caído até o primeiro portal. |
| **G.2** | Curvas de 90 Graus | ✅ (`level-g2`) | Rotação explícita em graus (`90°`) | Contornar o bosquinho usando giros explícitos de `90°` com apoio da bússola `🧭` no HUD. |
| **G.3** | Passo de Caranguejo! | ✅ (`level-g3`) | *Strafing* (`strafe_left(n)`, `strafe_right(n)`, `move_backward(n)`) | Desviar lateralmente de pedras mantendo o gatinho alinhado à ponte estreita à frente (4 blocos). |

### Ato 2 — O Jardim dos Ângulos *(Trilha do Sol — com Rastro Luminoso)*
| Código | Título | Status | Conceito Principal | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **G.4** | Atalho em 45° | ✅ (`level-g4`) | Ângulos diagonais (`45°`) | Cortar caminho em diagonal coletando estrelas-guia ao longo da reta inclinada com rastro no chão. |
| **G.5** | O Portal Quadrado | ✅ (`level-g5`) | Laço geométrico (`repita 4` + `90°`) | Traçar um quadrado luminoso visitando os 4 vértices (`4 × 90° = 360°`) para abrir o portal. |
| **G.6** | O Segredo do Triângulo | ✅ (`level-g6`) | Ângulo externo (`120°`) | Descobrir na prática, pelo rastro no chão, por que virar `120°` três vezes fecha um triângulo perfeito (`3 × 120° = 360°`). |

### Ato 3 — Autonomia em Campo Aberto *(Vale dos Pilares)*
| Código | Título | Status | Conceito Principal | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **G.7** | Radar Felino | ✅ (`level-g7`) | Sensor contínuo + *strafing* autônomo (`obstacle_ahead()`) | Percorrer o vale com pilares usando `while not at_goal()`: se obstáculo à frente → `strafe_right(2)` sem perder o rumo da meta! |
| **G.8** | Trilha das Curvas Livres | ✅ (`level-g8`) | Condicional + rotação + coleta explícita (`pegar`) | Seguir um corredor poligonal virando `45°` diante de obstáculos e coletando peixinhos com `if has_item_here(): pick_item()`. |
| **G.9** | Manobra Reutilizável | ✅ (`level-g9`) | Rotina 3D encapsulada (`def desviar_e_pular():`) | 3 barreiras idênticas (pedra + poça) na praia: encapsular a manobra com *strafe* + salto numa rotina e chamá-la 3×. |

### Ato 4 — Geometria Programável e Grande Final *(Pico das Estrelas)*
| Código | Título | Status | Conceito Principal | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **G.10** | Estrela Cadente (144°) | ✅ (`level-g10`) | Ângulo avançado (`144°`) + simetria | Desenhar uma estrela dourada de 5 pontas no topo do observatório (`repita 5 { andar(6); virar_direita(144°) }`). |
| **G.11** | Fábrica de Polígonos | ✅ (`level-g11`) | Função parametrizada (`def poligono(lados, angulo):`) | Usar função com 2 parâmetros numéricos livres para acender um quadrado (`90°`) e um triângulo (`120°`) gêmeos. |
| **G.12** | A Travessia 360° | ✅ (`level-g12`) | Grande Final (síntese completa do Grupo 2) | Aventura final unindo distâncias, `45°`/`120°`, *strafing*, pulo, laço e coleta de estrelas até o santuário! |
| **G.★** | Caixa de Areia 360° *(Bônus)* | ✅ (`level-g-sandbox`) | Criação livre de arte geométrica | Campo aberto (`22×22`) sem limite de blocos com todos os comandos 360° e rastro livre. |

---

## Grupo 3 — Modo Hardcore (Somente Código Python, sem Blocos) ✅

- **Regra do Modo:** O painel esquerdo substitui o Blockly por um **Editor de Código Python** (sem arrastar blocos).
- **Suporte Pedagógico:**
  - Guia rápido recolhível com a lista de funções liberadas na missão.
  - Mensagens de erro de sintaxe e indentação **100% em PT-BR amigável** apontando a linha exata.
  - Destaque da linha em execução sincronizado com o **Passo a Passo (Debug)** e com o mundo 3D.
- **Progressão:** Todas as missões dos Grupos 1 e 2 ficam jogáveis no Modo Hardcore, com medalha/estrelas próprias salvas separadamente no `ProgressStore`.
