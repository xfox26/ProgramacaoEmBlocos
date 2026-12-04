import * as Blockly from 'blockly';
import * as THREE from 'three';
import { PYTHON_FUNCTION_NAMES, SPEED_MULTIPLIERS } from '../types';

export function App() {
  const blocklyVersion = Blockly.VERSION;
  const threeRevision = THREE.REVISION;
  const speedLabels = Object.keys(SPEED_MULTIPLIERS).join(', ');
  const pythonFns = Object.values(PYTHON_FUNCTION_NAMES).join('(), ') + '()';

  return (
    <main className="stage0-shell">
      <section className="stage0-card" aria-label="Status da Etapa 0">
        <h1 className="stage0-title">Gatinho Aventureiro 3D</h1>
        <p className="stage0-subtitle">
          Fundação técnica configurada (Etapa 0). Bibliotecas carregadas e contratos prontos para
          iniciar a Etapa 1.
        </p>

        <div className="stage0-badges">
          <span className="stage0-badge">Blockly: {blocklyVersion}</span>
          <span className="stage0-badge">Three.js: r{threeRevision}</span>
          <span className="stage0-badge">Velocidades: {speedLabels}</span>
        </div>

        <p className="stage0-subtitle">
          Funções Python configuradas: <code>{pythonFns}</code>
        </p>

        <ol className="stage0-roadmap">
          <li>
            <strong>Etapa 1:</strong> Layout dividido, editor Blockly (PT-BR / Zelos) e painel
            Python sincronizado.
          </li>
          <li>
            <strong>Etapa 2:</strong> Mundo 3D em grade, cenários coloridos e Gatinho Aventureiro
            animado.
          </li>
          <li>
            <strong>Etapa 3:</strong> Simulação pura, motor assíncrono e controles Executar / Passo
            a Passo / Resetar.
          </li>
          <li>
            <strong>Etapa 4:</strong> 5 fases iniciais do MVP, estrelas, dicas, áudio procedural e
            salvamento local.
          </li>
        </ol>
      </section>
    </main>
  );
}
