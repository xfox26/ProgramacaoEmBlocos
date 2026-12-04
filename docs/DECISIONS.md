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
