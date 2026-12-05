# Catálogo Pedagógico de Missões — Gatinho Aventureiro 3D

Este documento define a trilha completa de missões do jogo, organizada em **3 grandes grupos**:
1. **Grupo 1 — Missões em Grade (Blocos A a F):** 33 missões progressivas divididas por conceitos de lógica de programação.
2. **Grupo 2 — Missões 360° (Bloco G):** movimentação contínua por graus e câmera em 3ª pessoa.
3. **Grupo 3 — Modo Hardcore (Python Puro):** todas as missões concluídas apenas digitando código Python, sem blocos.

---

## Grupo 1 — Missões em Grade (Grid 3D)

### Bloco A — Introdução e Movimento Básico (5 missões)
*Comandos liberados progressivamente: `andar`, `virar_esquerda`, `virar_direita`, `pular`, `pegar`.*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **A.1** | Primeiros Passos | ✅ (`level-01`) | Sequência linear | 3 passos em linha reta até a caminha. |
| **A.2** | A Curva do Caminho | ✅ (`level-02`) | Orientação esquerda/direita | Caminho simples com curvas desviando de árvores. |
| **A.3** | Labirinto do Jardim | 🔜 Nova | Curvas compostas em perspectiva | Trajeto sinuoso com múltiplas mudanças de direção (norte/sul/leste/oeste) consolidando a rotação relativa à seta guia. |
| **A.4** | Pulo e Tesouro! | ✅ (`level-03`) | Ações extras (`pular`, `pegar`) | Pular poça, pegar peixinho dourado e subir degrau até a caminha. |
| **A.5** | Saltos na Trilha | 🔜 Nova | Pulos múltiplos + curvas + item | Sequência com duas poças, mudança de direção e subida de dois degraus seguidos. |

---

### Bloco B — Loops, Mochila (1 Item) e Depósito por Cor (7 missões)
*Novos comandos: `repita N vezes`, `soltar` (`drop_item()`).*
*Regra da Mochila: em fases com zonas de depósito (`dropZones`), o gatinho carrega **no máximo 1 item por vez**, exibido visualmente sobre sua mochilinha 3D.*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **B.1** | A Ponte Comprida | ✅ (`level-04`) | Introdução suave a laços | Ponte reta de 5 casas (`repita 5 { andar }` = 2 blocos para 3★ vs. 5 blocos = 2★). |
| **B.2** | Volta na Praça | ✅ (`level-05`) | Laço com padrão composto | Contornar a praça pegando 3 novelos com `repita 3 { ... }`. |
| **B.3** | Saltos em Série | 🔜 Nova | Laço + `pular` + `pegar` | Ponte quebrada com poças regulares e peixinhos espaçados em padrão repetitivo. |
| **B.4** | Entregas Coloridas | 🔜 Nova | Estado e capacidade `1` (`pegar` / `soltar`) | Sem loop: pegar novelo azul e soltar na cama/cesto azul; depois pegar novelo amarelo e soltar no cesto amarelo. |
| **B.5** | Expressinho dos Novelos | 🔜 Nova | `pegar` / `soltar` + laço simples | 3 estações em linha ou corredor onde o gatinho pega e entrega cada novelo no cesto correspondente usando `repita`. |
| **B.6** | Escada Repetida | 🔜 Nova | Introdução a loop aninhado | Trajeto simétrico em formato de cruz/grade usando `repita` dentro de `repita`. |
| **B.7** | Fábrica de Carinho | 🔜 Nova | Loop aninhado + `pegar` / `soltar` | Coletar e entregar múltiplos novelos em pontos espelhados usando laços aninhados para alcançar 3★. |

---

### Bloco C — Tempo, Furtividade, Distração e Objetos Móveis (7 missões)
*Novos comandos: `esconder` (`hide()`), `esperar` (`wait()`), `miar` (`meow()`), `empurrar` (`push()`), `puxar` (`pull()`).*
*Novos elementos 3D: `tall_grass` (grama alta), `guard_dog` (cão de guarda por turnos com cone luminoso de visão), `movable_box` (caixa de papelão que bloqueia visão), `pressure_plate` + `gate` (botão de pressão e portão/ponte).*
*(Nota: Bloco expandido de 5 para 7 missões para acomodar `miar()` e botão de pressão sem comprimir a curva de aprendizado.)*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **C.1** | Silêncio na Grama Alta | ✅ (`level-c1`) | Furtividade e tempo por turno | Atravessar grama alta usando `esconder()` e `esperar()` enquanto 1 cão de guarda gira em ciclos determinísticos. |
| **C.2** | Olhos por Todo Lado | ✅ (`level-c2`) | Sincronização com 3 cães | Caminho mais longo exigindo planejar turnos entre 3 cães de guarda com padrões de rotação distintos. |
| **C.3** | No Ritmo da Patrulha | ✅ (`level-c3`) | Furtividade + laço (`repita`) | Corredor com moitas de grama alta espaçadas em compasso regular para cruzar usando `repita`. |
| **C.4** | Miau Misterioso | ✅ (`level-c4`) | Distração (`miar()`) | Sem caixa disponível: usar `miar()` para fazer o cão de guarda olhar para o outro lado por 2 turnos e passar atrás dele. |
| **C.5** | Esconde-Esconde com Caixa | ✅ (`level-c5`) | Interação com objeto móvel (`empurrar`, `puxar`) | Empurrar e puxar uma caixa de papelão para a frente do cão de guarda, bloqueando seu cone de visão. |
| **C.6** | Armazém dos Cães | ✅ (`level-c6`) | Puzzle espacial com múltiplas caixas | Posicionar 2 caixas para criar corredor seguro entre vários cães de guarda e alcançar a caminha. |
| **C.7** | A Ponte do Botão | ✅ (`level-c7`) | Causa e efeito (`pressure_plate` + `gate`) | Empurrar/puxar a caixa até um botão de pressão no chão para abrir o portão (ou estender a ponte) evitando o vigia. |

---

### Bloco D — Rotinas / Funções Simplificadas (5 missões)
*Novos blocos simplificados para 8 anos: `definir rotina [nome]` e `chamar [nome]` (exibidos em Python como `def nome():` e `nome()`).*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **D.1** | Pulo em Dose Dupla | ✅ (`level-d1`) | Criar e chamar 1 rotina simples | 3 trechos iguais separados por curvas (*andar → pular poça → andar*). Criar a rotina `atravessar_poca()` e chamá-la 3 vezes. |
| **D.2** | Entregador Organizado | ✅ (`level-d2`) | Encapsular tarefa longa repetida | 3 pares idênticos de entrega (ir até o novelo, pegar, ir ao cesto, soltar). Criar `entregar_novelo()` deixa o principal limpo. |
| **D.3** | Escadaria no Jardim | ✅ (`level-d3`) | Rotina + laço (`repita`) | Degraus/canteiros simétricos onde uma rotina é chamada dentro de `repita` (ou contém `repita`) para bater a meta de 3★. |
| **D.4** | Missão Dupla no Quintal | ✅ (`level-d4`) | Decomposição em 2 rotinas | Separar o desafio em duas rotinas com nomes claros: `tapar_vigia()` (mover caixa) e `passar_escondido()` (grama alta + espera). |
| **D.5** | O Grande Resgate Felino | ✅ (`level-d5`) | Integração total do Grid | Missão final combinando 2 rotinas (uma podendo chamar a outra), furtividade, caixa/botão, entrega por cor e pulos. |

---

### Bloco E — Sensores e Condicionais (4 missões)
*Novos blocos: `se [condição] faça`, `se [condição] faça ... senão`, `repita até chegar na caminha` (`while not at_goal():`).*
*Sensores: `caminho livre à frente?` (`path_clear()`), `tem item aqui?` (`has_item_here()`), `cão olhando?` (`dog_watching()`).*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **E.1** | Caminho Seguro | ✅ (`level-e1`) | Desvio condicional (`if / else`) | Corredor com desvio onde o código decide virar automaticamente quando `not path_clear()`. |
| **E.2** | Até a Caminha | ✅ (`level-e2`) | Laço condicional (`while not at_goal()`) | Seguir um corredor em "L" ou escada de tamanho qualquer usando laço condicional + `se`. |
| **E.3** | Colheita Inteligente | ✅ (`level-e3`) | Decisão por sensor de item | Passar por várias casas onde alguns peixinhos aparecem alternados, usando `if has_item_here(): pick_item()`. |
| **E.4** | Patrulha Esperta | ✅ (`level-e4`) | Sensor de perigo (`dog_watching()`) | Cruzar grama alta checando automaticamente `if dog_watching(): hide()` antes de avançar. |

---

### Bloco F — Variáveis e Funções com Argumentos e Retorno (5 missões)
*Novos blocos: `definir variável [x] = [valor]`, `mudar [x] em [+1/-1]`, `definir função [nome]([arg])`, `retornar [valor]`.*

| Código | Título | Status | Conceito Pedagógico | Resumo da Missão |
| :--- | :--- | :---: | :--- | :--- |
| **F.1** | Contador de Passos | 🔜 Nova | Variável numérica simples | Guardar um número em `passos = 4` e usá-lo dentro de `repita passos vezes` para atravessar trechos proporcionais. |
| **F.2** | Espiral dos Peixinhos | 🔜 Nova | Variável mutável (`passos = passos + 1`) | Percorrer uma espiral crescente (1, 2, 3, 4 passos por lado) incrementando a variável `passos` a cada curva! |
| **F.3** | Pontes Sob Medida | 🔜 Nova | Função com argumento (`def atravessar(largura):`) | 3 pontes de comprimentos diferentes (`2`, `4` e `3`): criar uma única função com parâmetro `largura` e chamá-la 3 vezes. |
| **F.4** | Correio Parametrizado | 🔜 Nova | Função com múltiplos argumentos / entregas | Entregar novelos em distâncias variadas chamando `entregar(ida, volta)`. |
| **F.5** | O Oráculo da Caminha | 🔜 Nova | Função com retorno (`return`) | Criar função que calcula e retorna quantos passos/pulos são necessários (ou booleano de segurança) e usar o valor retornado em `repita` / `se`. |

---

## Grupo 2 — Missões 360° em Graus e Visão em 3ª Pessoa (Bloco G)

*Modo `movementMode: "free360"` com `cameraMode: "third_person"`.*
*Novos comandos parametrizados: `move_forward(steps)`, `turn_left(degrees)`, `turn_right(degrees)` + rastro luminoso opcional (`drawTrail`).*

| Código | Título | Conceito Principal | Resumo da Missão |
| :--- | :--- | :--- | :--- |
| **G.1** | Primeira Volta em 3ª Pessoa | Câmera atrás do gatinho + graus `90°` | Caminhar em campo aberto até a caminha acompanhando a câmera em 3ª pessoa. |
| **G.2** | Atalho em 45° | Ângulos diagonais (`45°`, `135°`) | Cortar caminho em diagonal por um jardim sem bater nas árvores. |
| **G.3** | Desenhando um Quadrado | Rastro luminoso + `repita 4` (`90°`) | Modo Tartaruga 3D: desenhar um quadrado brilhante no piso para ativar o portal. |
| **G.4** | Triângulo Mágico | Ângulo externo (`120°`) | Descobrir que virar `120°` três vezes fecha um triângulo luminoso! |
| **G.5** | Estrela Cadente | Ângulos avançados (`144°`) + variável | Desenhar uma estrela dourada combinando laço e graus. |
| **G.6** | Grande Jardim 360° | Funções com argumentos em campo aberto | Desenhar formas e coletar itens em ângulos livres usando `poligono(lados, tamanho)`. |

---

## Grupo 3 — Modo Hardcore (Somente Código Python, sem Blocos)

- **Regra do Modo:** O painel esquerdo substitui o Blockly por um **Editor de Código Python** (sem arrastar blocos).
- **Suporte Pedagógico:**
  - Guia rápido recolhível com a lista de funções liberadas na missão.
  - Mensagens de erro de sintaxe e indentação **100% em PT-BR amigável** apontando a linha exata.
  - Destaque da linha em execução sincronizado com o **Passo a Passo (Debug)** e com o mundo 3D.
- **Progressão:** Todas as missões dos Grupos 1 e 2 ficam jogáveis no Modo Hardcore, com medalha/estrelas próprias salvas separadamente no `ProgressStore`.
