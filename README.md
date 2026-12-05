# Gatinho Aventureiro 3D — Programação em Blocos

Aplicativo web educativo 100% em **Português (PT-BR)** desenvolvido para ensinar lógica de programação básica a crianças a partir de **8 anos**, combinando programação visual em blocos, mundo 3D interativo e visualização sincronizada de código Python real.

---

## Visão Geral do Projeto

A interface é organizada em **tela dividida**:

1. **Painel Esquerdo — Programação em Blocos:** Editor visual estilo Scratch usando **Google Blockly** (renderizador `Zelos` e tradução `pt-br`), onde a criança encaixa comandos em português a partir do bloco inicial fixo *"Quando clicar em Executar"*.
2. **Painel Direito — Mundo 3D (Gatinho Aventureiro):** Cenário leve, colorido e *low-poly/voxel* renderizado em **Three.js**. Nas fases iniciais (MVP), a movimentação ocorre em **grade 3D**, com arquitetura preparada para evolução futura para **movimentação livre 360°**. O gatinho precisa desviar de obstáculos, pular poças e degraus, coletar peixinhos/novelos e alcançar sua caminha aconchegante.
3. **Painel de Código Python (Recolhível):** Exibe em tempo real o código **Python** equivalente aos blocos encaixados (com funções em inglês como `move_forward()` e estrutura Python real como `for i in range(N):`), iluminando a linha ativa em sincronia com o bloco e a animação 3D.

---

## Stack Tecnológica

| Camada | Tecnologia | Papel |
| :--- | :--- | :--- |
| **Build & Tooling** | Vite + TypeScript (`strict`) | Empacotamento rápido e contratos tipados |
| **Casca de UI** | React + CSS Modules | HUD, barras de controle, painel Python, modais de estrelas e dicas |
| **Editor de Blocos** | Google Blockly (`zelos`) | Montagem visual em PT-BR e geração dupla (JS executável + Python exibido) |
| **Renderização 3D** | Three.js | Cena *low-poly/voxel*, câmera isométrica (com rotação 90°), personagem e partículas |
| **Testes** | Vitest | Testes unitários do motor, simulação pura, mapeamento Python e solubilidade das fases |

> **Fronteira arquitetural:** `src/blockly/`, `src/engine/`, `src/simulation/` e `src/world3d/` são escritos em TypeScript puro e **não importam React**. O React atua apenas como casca declarativa de interface.

---

## Comandos Principais

```bash
# Instalar dependências
npm install

# Subir servidor de desenvolvimento
npm run dev

# Verificar tipagem TypeScript (strict)
npm run typecheck

# Executar suíte de testes unitários
npm test

# Gerar build de produção (typecheck + Vite)
npm run build
```

---

## Documentação e Controle do Projeto

- [Revisão Geral e Plano de Estabilização (Etapa 10.5)](docs/REVISAO_GERAL.md) — Diagnóstico de código, layout (desktop/mobile), pedagogia e gráficos 3D.
- [Catálogo Pedagógico de Missões](docs/MISSIONS.md) — Trilha completa organizada em Blocos A–F (Grid), Grupo 2 (360° em 3ª pessoa) e Grupo 3 (Modo Hardcore em Python).
- [Roteiro de Desenvolvimento por Etapas](docs/ROADMAP.md) — Plano técnico detalhado das Etapas 0 a 12 com categoria dedicada de missões e entregas testáveis.
- [Checklist Operacional de Tarefas](TASKS.md) — Acompanhamento passo a passo do que está concluído e do próximo marco.
- [Decisões Arquiteturais e de Design (ADRs)](docs/DECISIONS.md) — Registro das escolhas aprovadas e convenções técnicas obrigatórias.
- [Especificação do Esquema JSON de Fases](docs/LEVEL_SCHEMA.md) — Contrato completo para criação e validação de novas fases.
