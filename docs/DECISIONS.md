# Registro de Decisões Arquiteturais e de Design (ADRs)

Este documento registra as decisões técnicas e pedagógicas aprovadas para o projeto **Gatinho Aventureiro 3D** e serve como contrato obrigatório para todas as etapas de implementação.

---

## ADR-001 — Tema do Personagem e Mundo: Gatinho Aventureiro
- **Decisão:** Adotar o tema **Gatinho Aventureiro** em estilo *low-poly/voxel* colorido.
- **Implicações:**
  - Personagem principal: gatinho expressivo com orelhas, focinho/bigodes, rabo animado e mochilinha de explorador.
  - Coletáveis: peixinhos dourados (`fish`), novelos de lã (`yarn`) e estrelinhas bônus (`star`).
  - Objetivo da fase: caminha aconchegante / portal acolhedor do gatinho.
  - Mensagens de erro amigáveis (colisão com árvore/pedra gera animação cômica de "boing" com estrelinhas; queda em poça/água gera "splash" divertido e incentivo para tentar novamente).

---

## ADR-002 — Casca de UI em React + Núcleo Imperativo em TypeScript Puro
- **Decisão:** Utilizar **Vite + TypeScript (`strict`) + React + CSS Modules** apenas para a interface declarativa (`src/ui/` e `src/app/`).
- **Fronteira Rígida:**
  - Os módulos `src/blockly/`, `src/engine/`, `src/simulation/`, `src/world3d/`, `src/audio/` e `src/storage/` **nunca importam React**.
  - Blockly e Three.js são instanciados por controladores TypeScript montados em um único container HTML (`<div ref>`) e expõem métodos explícitos `dispose()`.
  - Compatibilidade garantida com `React.StrictMode` em desenvolvimento (montagem dupla limpa sem vazamento de contexto WebGL ou listeners duplicados).

---

## ADR-003 — Edição de Blocos Durante e Após a Execução
- **Decisão:** Travar a edição do workspace do Blockly enquanto `ExecutionStatus === 'RUNNING'` (ou `'STEP_PAUSED'`).
- **Auto-reset ao editar:** Ao terminar, falhar ou parar uma execução (`COMPLETED` / `FAILED`), o estado visual final permanece visível para que a criança entenda o que aconteceu; porém, **qualquer alteração nos blocos** no Blockly dispara automaticamente o reset limpo da simulação e reposiciona o gatinho no ponto inicial.

---

## ADR-004 — Controle de Câmera 3D
- **Decisão:** Adotar **ângulo isométrico otimizado por fase** como padrão, acompanhado de **botões opcionais para girar a câmera em incrementos de `90°`** (horário/anti-horário) ao redor do centro do mapa.
- **Restrições de segurança:** Manter inclinação vertical fixa/limitada para impedir que a câmera atravesse o chão ou deixe a criança desorientada olhando o cenário de cabeça para baixo.

---

## ADR-005 — Idioma da Interface vs. Painel Python
- **Decisão:**
  - **100% em PT-BR:** toda a interface do usuário, dicas, modais, mensagens de feedback, títulos de fases, documentação e todos os blocos/categorias do Blockly.
  - **Funções em inglês no Painel Python:** o painel exibe sintaxe Python real (`for i in range(N):`) chamando funções em inglês:
    - `andar` → `move_forward()`
    - `virar_esquerda` → `turn_left()`
    - `virar_direita` → `turn_right()`
    - `pular` → `jump()`
    - `pegar` → `pick_item()`
- **Justificativa:** Familiariza a criança gradualmente com os identificadores reais usados no Python e em linguagens profissionais, mantendo a compreensão conceitual imediata pelos blocos em português.

---

## ADR-006 — Motor de Execução Assíncrono e Interrupção Limpa
- **Decisão:** Executar o código JavaScript gerado pelo Blockly dentro de uma `AsyncFunction` controlada com acesso exclusivo a uma `api` restrita (`api.exec`, `api.loopTick`), protegida por:
  1. **`activeRunId` (`RunToken`):** invalida execuções anteriores instantaneamente.
  2. **`AbortController`:** propaga cancelamento imediato para as interpolações no `requestAnimationFrame` do Three.js.
  3. **`StepGate`:** barreira baseada em `Promise` para pausar/avançar no modo *Passo a Passo (Debug)* e rejeitar com `ExecutionCancelledError` ao resetar.
  4. **Guarda de loop (`MAX_STEPS = 500`):** impede travamentos em laços grandes/aninhados.
  5. **Sanitização de argumentos no gerador:** todo número inserido no bloco `repita` é sanitizado (`Math.max(0, Math.min(99, Math.trunc(Number(n))))`), evitando injeção de código.
- **Justificativa:** Permite adicionar blocos futuros com condicionais e sensores (`se caminho_livre()`) sem reescrever o motor.

---

## ADR-007 — Mapeamento Exato Blockly ↔ Python por Instrumentação (`#@@BID:<id>@@`)
- **Decisão:** O gerador Python anexa o identificador único do bloco (`#@@BID:<blockId>@@`) ao final de cada linha gerada. O parser (`pythonMapper.ts`) remove os marcadores antes da exibição e produz `{ lines, blockToLines }`.
- **Justificativa:** Resolve com 100% de precisão casos com blocos repetidos (ex.: quatro `move_forward()` seguidos) e laços aninhados, além de viabilizar destaque reverso (passar o mouse na linha Python destaca o bloco correspondente no Blockly).

---

## ADR-008 — Convenção Matemática 3D Unificada (Grade e Futuro 360°)
- **Decisão:**
  - Eixos Three.js (mão direita, `Y` para cima): Norte = `-Z`, Leste = `+X`, Sul = `+Z`, Oeste = `-X`.
  - Orientação armazenada sempre em graus contínuos `yawDeg` no sentido horário:
    - `0°` = Norte (`-Z`)
    - `90°` = Leste (`+X`)
    - `180°` = Sul (`+Z`)
    - `270°` = Oeste (`-X`)
  - Vetor frontal unitário: `(Math.sin(yawRad), 0, -Math.cos(yawRad))`.
  - Rotação do rig 3D no Three.js (assumindo que a frente local do gatinho aponta para `-Z`):
    `mesh.rotation.y = -THREE.MathUtils.degToRad(yawDeg)`.
- **Justificativa:** Elimina inversões clássicas entre esquerda/direita no espaço 3D e garante transição transparente para blocos de ângulo livre no futuro (`turn_right(45)`).

---

## ADR-009 — Organização Curricular por Blocos de Missões (A–F, 360° e Hardcore)
- **Decisão:** Agrupar a progressão pedagógica em blocos temáticos (consultar [docs/MISSIONS.md](MISSIONS.md)):
  - **Grupo 1 (Grid):** Bloco A (movimento básico), Bloco B (loops + mochila 1 item + depósito por cor), Bloco C (furtividade + tempo por turno + distração + caixas/botão), Bloco D (rotinas simplificadas), Bloco E (sensores e condicionais) e Bloco F (variáveis e funções com argumentos/retorno).
  - **Grupo 2 (360°):** Bloco G (graus contínuos + câmera 3ª pessoa + rastro luminoso).
  - **Grupo 3 (Hardcore):** todas as missões resolvidas apenas digitando Python.
- **Justificativa:** Mantém o princípio de *uma nova variável cognitiva por vez*, suavizando transições para crianças de 8 anos.

---

## ADR-010 — Mochila de 1 Item para Missões de Entrega (Bloco B em diante)
- **Decisão:** Em fases sem `dropZones`, `pick_item()` coleta itens diretamente. Em fases com `dropZones` coloridas, o gatinho só pode carregar **1 item por vez** (exibido visualmente sobre sua mochilinha 3D) e usa `drop_item()` (`soltar`) para entregá-lo no cesto da cor correspondente.
- **Justificativa:** Torna concreto o conceito de *estado atual* antes da introdução formal de variáveis.

---

## ADR-011 — Cães de Guarda Orientados a Turnos Determinísticos (Bloco C)
- **Decisão:** Todo cão de guarda avança **1 passo de seu ciclo de patrulha/rotação a cada ação executada** (`andar`, `esconder`, `esperar`, `miar`, `empurrar`, `puxar`, etc.), exibindo um cone luminoso de visão no piso.
- **Justificativa:** Garante 100% de determinismo independente do seletor de velocidade (`Lento / Normal / Rápido`) e do modo *Passo a Passo (Debug)*.

---

## ADR-012 — Blocos Simplificados de Rotinas e Funções (Blocos D e F)
- **Decisão:** Em vez do plugin padrão de procedimentos com engrenagem mutator do Blockly, usar **blocos simplificados próprios** para `definir rotina [nome]` + `chamar [nome]` no Bloco D, evoluindo no Bloco F para parâmetro/retorno explícito.
- **Justificativa:** Reduz o atrito visual para crianças de 8 anos mantendo geração real de `def nome():` e `def nome(arg):` no Painel Python.

---

## ADR-013 — Câmera em 3ª Pessoa no Modo 360° (Grupo 2)
- **Decisão:** Nas fases `free360`, a câmera padrão acompanha o gatinho por trás e acima (`third_person`), alinhada à sua direção `yawDeg`, com botão opcional para espiar de cima ao conferir ângulos e desenhos.

---

## ADR-014 — Interpretador AST Educacional de Python para o Modo Hardcore (Grupo 3)
- **Decisão:** Implementar um parser/interpretador AST de subconjunto Python em **TypeScript puro** (sem Pyodide), ligado diretamente ao `ExecutionEngine`.
- **Justificativa:** Carregamento instantâneo (0 KB externo), execução passo a passo com destaque exato da linha no editor e mensagens de erro de sintaxe/indentação amigáveis em PT-BR.

---

## ADR-015 — Toolbox Categorizada Opcional e Shadow Blocks (Etapa 10.5.2 / refinada após Etapa 12)
- **Decisão:** Manter **lista direta sem agrupamento (`flyoutToolbox`) como padrão** em todas as fases (preservando os **shadow blocks** `valor_numero` nos slots numéricos) e exibir um **seletor no topo da coluna de blocos (`☰ Sem agrupar` | `🗂️ Agrupar`)** que permite alternar para **`categoryToolbox` recolhível** a qualquer momento, salvando a preferência do usuário no `localStorage` (`ProgressStore.toolboxGrouped`).
- **Justificativa:** Em muitas fases há poucos blocos disponíveis e o agrupamento automático criava cliques extras para encontrar comandos. Deixar a lista direta como padrão acelera a montagem para crianças, enquanto a opção agrupada continua a um clique para fases densas (como `F.4` ou `Caixa de Areia 360°`) e telas menores.

---

## ADR-016 — Layout Responsivo com Abas em Telas Menores e Câmera Adaptativa (Etapa 10.5.2)
- **Decisão:** Em viewports abaixo de `900px` (tablet estreito e mobile), substituir o empilhamento vertical com scroll de página por **navegação por abas fixas** (*Blocos* / *Mundo 3D* / *Python*) com barra de execução sempre visível (`sticky`) e **troca automática para a aba Mundo 3D** ao acionar *Executar* ou *Passo a Passo*. A câmera 3D deve ajustar automaticamente sua distância conforme o `aspect` da viewport para nunca cortar as bordas de mapas largos em modo retrato.
- **Justificativa:** Garante que a criança veja imediatamente o resultado da execução no celular/tablet sem precisar rolar a tela para encontrar o palco 3D nem perder acesso aos botões de controle.

---

## ADR-017 — Clareza Visual 3D, Paleta por Tema e Otimização de Draw Calls (Etapa 10.5.4)
- **Decisão:**
  - Aplicar presets dedicados de céu, fog e iluminação para cada `theme` (`meadow`, `park`, `beach`, `night`), mantendo o tabuleiro sempre bem legível mesmo em `night`.
  - Garantir encaixe sem frestas entre tiles de solo/água, silhuetas inconfundíveis entre cestos de depósito e caminha objetivo, cone de visão dos cães legível acima da grama alta (com indicação de próximo turno) e ligação visual entre botões de pressão e portões/pontes.
  - Compartilhar geometrias e materiais por nível (`LevelBuilder3D`) e desativar sombras em detalhes minúsculos (tufos de grama rasa) para manter 60 FPS estáveis em Chromebooks escolares e dispositivos móveis.

---

## ADR-018 — Movimentação Contínua 360°, Strafing com Propósito e Precisão Tolerante (Etapa 11)
- **Decisão:**
  - Estruturar o Grupo 2 (Bloco G) como **1 aventura linear contínua de 12 missões em 4 Atos (`G.1`–`G.12`) + Caixa de Areia 360°**, onde cada missão é uma cena leve interligada narrativamente (evitando um mapa único gigante difícil de resetar/testar).
  - Introduzir *strafing* (`strafe_left(n)` / `strafe_right(n)`) **após** consolidar `move_forward(n)`, `jump()` e `turn_*(90°)`, vinculando-o a cenários com propósito computacional claro (desvios laterais em corredores estreitos e desvio autônomo com `obstacle_ahead()` sem perder a direção do objetivo).
  - Utilizar **colisão e coleta varridas (segmento vs. círculo)** em `Free360MovementStrategy`, raios generosos (`>= 0.70`) desenhados no chão, régua de unidades no piso, alternância `🎥 3ª Pessoa ↔ 🗺️ Vista de Cima`, presets de ângulos (`45°/90°/120°/135°/144°/180°`) nos Atos iniciais evoluindo para expressões livres no Ato 4, e `autoCollect: true` nas fases geométricas (reservando `pegar` explícito para fases de sensor de item).
- **Justificativa:** Garante que crianças a partir de 8 anos explorem geometria e vetores 3D com precisão visual e zero frustração por erro de arredondamento ou travessia de obstáculos (*tunneling*).

## ADR-019 — Modo Hardcore: Transpilador AST de Subconjunto Python em TS Puro (Etapa 12)
- **Decisão:**
  - Implementar em `src/pythonRuntime/` um lexer sensível à indentação, parser descendente recursivo e transpilador AST → JS assíncrono em **TypeScript puro (0 KB externo)**, sem depender de Pyodide/Brython ou Monaco/CodeMirror.
  - Validar chamadas contra a lista branca derivada de `level.pedagogy.allowedBlocks`, emitindo erros didáticos em PT-BR com número exato de linha (`PythonCompileError`) e integrando diretamente com o `ExecutionEngine` (`StepGate`, `MAX_STEPS`, destaque da linha em execução).
  - Oferecer editor interativo leve (`PythonEditorPane`) com colorização sincronizada, auto-indentação (`Tab`/`Enter`), guia rápido clicável de comandos liberados e progressão de medalhas `🔥` salva separadamente no `ProgressStore`.
- **Justificativa:** Mantém o bundle enxuto e o carregamento instantâneo em qualquer dispositivo escolar/mobile, garante segurança total contra injeção de código arbitrário e permite reutilizar todas as 48 missões dos Grupos 1 e 2 no desafio de Python puro.



