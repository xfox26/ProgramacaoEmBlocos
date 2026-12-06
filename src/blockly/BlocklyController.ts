import * as Blockly from 'blockly';
import * as ptBr from 'blockly/msg/pt-br';
import type { BlockTypeId, PythonProjection } from '../types';
import { START_BLOCK_TYPE, registerMvpBlocks } from './blocks';
import {
  generateExecutableJsFromWorkspace,
  generatePythonFromWorkspace,
} from './generators';
import { buildToolboxConfig } from './toolboxBuilder';

const DEFAULT_ALLOWED_BLOCKS: BlockTypeId[] = [
  'andar',
  'virar_esquerda',
  'virar_direita',
  'pular',
  'pegar',
  'soltar',
  'esconder',
  'esperar',
  'miar',
  'empurrar',
  'puxar',
  'repita',
  'definir_rotina',
  'chamar_rotina',
  'se_faca',
  'se_senao',
  'enquanto_nao_meta',
  'sensor_caminho_livre',
  'sensor_tem_item',
  'sensor_cao_olhando',
  'nao_logico',
  'definir_variavel',
  'mudar_variavel',
  'ler_variavel',
  'valor_numero',
  'soma_num',
  'repita_expr',
  'definir_funcao_1',
  'definir_funcao_2',
  'chamar_funcao_1',
  'chamar_funcao_2',
  'chamar_funcao_ret',
  'retornar_valor',
];

let localeConfigured = false;
let catTheme: Blockly.Theme | null = null;

function ensureBlocklySetup(): Blockly.Theme {
  if (!localeConfigured) {
    Blockly.setLocale(ptBr as unknown as Record<string, string>);
    localeConfigured = true;
  }

  registerMvpBlocks();

  if (!catTheme) {
    catTheme = Blockly.Theme.defineTheme('gatinho_zelos', {
      name: 'gatinho_zelos',
      base: Blockly.Themes.Zelos,
      componentStyles: {
        workspaceBackgroundColour: '#fdf8f0',
        toolboxBackgroundColour: '#f5efe4',
        toolboxForegroundColour: '#2c2a29',
        flyoutBackgroundColour: '#f5efe4',
        flyoutForegroundColour: '#2c2a29',
        flyoutOpacity: 0.96,
        scrollbarColour: '#d5c7b2',
        insertionMarkerColour: '#f28c38',
        insertionMarkerOpacity: 0.35,
      },
      fontStyle: {
        family: 'Nunito, system-ui, sans-serif',
        weight: '700',
        size: 12,
      },
    });
  }

  return catTheme;
}

export interface WorkspaceChangeMeta {
  playSnap: boolean;
}

export interface BlocklyControllerOptions {
  allowedBlocks?: BlockTypeId[];
  toolboxGrouped?: boolean;
  onWorkspaceChange?: (meta: WorkspaceChangeMeta) => void;
}

/**
 * Controlador TypeScript puro do workspace Blockly (zero dependência de React).
 */
export class BlocklyController {
  private readonly container: HTMLElement;
  private workspace: Blockly.WorkspaceSvg;
  private allowedBlocks: BlockTypeId[];
  private toolboxGrouped: boolean;
  private toolboxKind: 'flyoutToolbox' | 'categoryToolbox';
  private readonly resizeObserver: ResizeObserver;
  private readonly changeListeners = new Set<(meta: WorkspaceChangeMeta) => void>();
  private isLocked = false;
  private isDisposed = false;

  constructor(container: HTMLElement, options: BlocklyControllerOptions = {}) {
    this.container = container;
    ensureBlocklySetup();
    this.allowedBlocks = [...(options.allowedBlocks ?? DEFAULT_ALLOWED_BLOCKS)];
    this.toolboxGrouped = Boolean(options.toolboxGrouped);

    if (options.onWorkspaceChange) {
      this.changeListeners.add(options.onWorkspaceChange);
    }

    const initialToolbox = buildToolboxConfig(this.allowedBlocks, {
      grouped: this.toolboxGrouped,
    });
    this.toolboxKind =
      initialToolbox.kind === 'categoryToolbox' ? 'categoryToolbox' : 'flyoutToolbox';
    this.workspace = this.createWorkspace(initialToolbox);

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });
    this.resizeObserver.observe(container);
  }

  private createWorkspace(toolbox: Blockly.utils.toolbox.ToolboxInfo): Blockly.WorkspaceSvg {
    const theme = ensureBlocklySetup();
    const isNarrow = this.container.clientWidth > 0 && this.container.clientWidth < 500;
    const ws = Blockly.inject(this.container, {
      renderer: 'zelos',
      theme,
      toolbox,
      trashcan: true,
      sounds: false,
      grid: {
        spacing: 24,
        length: 3,
        colour: '#e9dfd0',
        snap: true,
      },
      zoom: {
        controls: true,
        wheel: false,
        startScale: isNarrow ? 0.78 : 0.92,
        maxScale: 1.4,
        minScale: 0.6,
        scaleSpeed: 1.15,
      },
      move: {
        scrollbars: true,
        drag: true,
        wheel: true,
      },
    });

    this.workspace = ws;
    this.ensureStartBlock();

    ws.addChangeListener((event) => {
      if (this.isDisposed || this.workspace !== ws) return;

      // Mantém blocos soltos visualmente esmaecidos e fora da compilação.
      Blockly.Events.disableOrphans(event);

      // Garante que o bloco chapéu inicial nunca desapareça.
      if (event.type === Blockly.Events.BLOCK_DELETE) {
        this.ensureStartBlock();
      }

      if (!event.isUiEvent) {
        const isDisabledChange =
          event.type === Blockly.Events.BLOCK_CHANGE &&
          (event as Blockly.Events.BlockChange).element === 'disabled';
        if (isDisabledChange) {
          return;
        }

        const isSnap =
          event.type === Blockly.Events.BLOCK_CREATE ||
          (event.type === Blockly.Events.BLOCK_MOVE &&
            Boolean((event as Blockly.Events.BlockMove).newParentId));

        for (const listener of this.changeListeners) {
          listener({ playSnap: isSnap });
        }
      }
    });

    return ws;
  }

  /**
   * Atualiza a toolbox dinâmica conforme os blocos permitidos na fase.
   */
  public setAllowedBlocks(allowedBlocks: BlockTypeId[]): void {
    if (this.isDisposed) return;
    this.allowedBlocks = [...allowedBlocks];
    this.applyToolbox();
  }

  /**
   * Alterna entre lista direta (`flyoutToolbox`) e categorias agrupadas (`categoryToolbox`)
   * preservando os blocos atuais no workspace.
   */
  public setToolboxGrouped(grouped: boolean): void {
    if (this.isDisposed || this.toolboxGrouped === grouped) return;
    this.toolboxGrouped = grouped;
    this.applyToolbox();
  }

  private applyToolbox(): void {
    const nextToolbox = buildToolboxConfig(this.allowedBlocks, {
      grouped: this.toolboxGrouped,
    });
    const nextKind =
      nextToolbox.kind === 'categoryToolbox' ? 'categoryToolbox' : 'flyoutToolbox';

    if (nextKind === this.toolboxKind) {
      this.workspace.updateToolbox(nextToolbox);
      return;
    }

    const saved = Blockly.serialization.workspaces.save(this.workspace);
    this.workspace.dispose();
    this.toolboxKind = nextKind;
    this.createWorkspace(nextToolbox);

    Blockly.Events.disable();
    try {
      Blockly.serialization.workspaces.load(saved, this.workspace);
      this.ensureStartBlock();
    } finally {
      Blockly.Events.enable();
    }
    this.applyLockToBlocks(this.isLocked);
  }

  /**
   * Gera a projeção Python limpa e o mapeamento blockId -> linhas em tempo real.
   */
  public getPythonProjection(): PythonProjection {
    if (this.isDisposed) {
      return { lines: [], blockToLines: new Map() };
    }
    return generatePythonFromWorkspace(this.workspace);
  }

  /**
   * Gera o código JavaScript assíncrono executável para o ExecutionEngine.
   */
  public getExecutableJs(): string {
    if (this.isDisposed) return '';
    return generateExecutableJsFromWorkspace(this.workspace);
  }

  /**
   * Destaca um bloco específico durante a execução sincronizada (ou limpa com null).
   */
  public highlightBlock(blockId: string | null): void {
    if (this.isDisposed) return;
    this.workspace.highlightBlock(blockId);
  }

  /**
   * Trava ou destrava a edição dos blocos e a toolbox/flyout (ADR-003: travado enquanto RUNNING/STEP_PAUSED).
   */
  public setLocked(locked: boolean): void {
    if (this.isDisposed || this.isLocked === locked) return;
    this.isLocked = locked;
    this.container.classList.toggle('blockly-locked', locked);
    this.applyLockToBlocks(locked);
  }

  private applyLockToBlocks(locked: boolean): void {
    for (const block of this.workspace.getAllBlocks(false)) {
      if (block.type === START_BLOCK_TYPE) {
        block.setDeletable(false);
        block.setMovable(!locked);
      } else {
        block.setMovable(!locked);
        block.setDeletable(!locked);
        block.setEditable(!locked);
      }
    }
  }

  /**
   * Retorna o bloco chapéu inicial "Quando clicar em Executar".
   */
  public getStartBlock(): Blockly.Block | null {
    const blocks = this.workspace.getBlocksByType(START_BLOCK_TYPE, false);
    return blocks[0] ?? null;
  }

  /**
   * Conta quantos blocos estão conectados abaixo do bloco chapéu inicial e nas rotinas definidas,
   * excluindo o bloco inicial fixo e blocos soltos (órfãos).
   */
  public getConnectedBlockCount(): number {
    let count = 0;

    const startBlock = this.getStartBlock();
    const firstChild = startBlock?.getNextBlock();
    if (firstChild) {
      count += firstChild.getDescendants(false).length;
    }

    const functionBlockTypes = ['definir_rotina', 'definir_funcao_1', 'definir_funcao_2'] as const;
    for (const blockType of functionBlockTypes) {
      for (const fnBlock of this.workspace.getBlocksByType(blockType, false)) {
        count += fnBlock.getDescendants(false).length;
      }
    }

    return count;
  }

  /**
   * Retorna os tipos únicos de blocos conectados no programa principal e nas rotinas/funções definidas.
   */
  public getConnectedBlockTypes(): BlockTypeId[] {
    const types = new Set<BlockTypeId>();

    const startBlock = this.getStartBlock();
    const firstChild = startBlock?.getNextBlock();
    if (firstChild) {
      for (const block of firstChild.getDescendants(false)) {
        types.add(block.type as BlockTypeId);
      }
    }

    const functionBlockTypes = ['definir_rotina', 'definir_funcao_1', 'definir_funcao_2'] as const;
    for (const blockType of functionBlockTypes) {
      for (const fnBlock of this.workspace.getBlocksByType(blockType, false)) {
        for (const block of fnBlock.getDescendants(false)) {
          types.add(block.type as BlockTypeId);
        }
      }
    }

    return Array.from(types);
  }

  /**
   * Retorna o workspace subjacente para uso pelos geradores na Etapa 1.3.
   */
  public getWorkspace(): Blockly.WorkspaceSvg {
    return this.workspace;
  }

  public getStateJson(): Record<string, unknown> {
    return Blockly.serialization.workspaces.save(this.workspace);
  }

  public loadStateJson(state: Record<string, unknown>): void {
    if (this.isDisposed) return;
    Blockly.Events.disable();
    try {
      Blockly.serialization.workspaces.load(state, this.workspace);
      this.ensureStartBlock();
    } finally {
      Blockly.Events.enable();
    }
    this.applyLockToBlocks(this.isLocked);
  }

  public resetToStartBlock(): void {
    if (this.isDisposed) return;
    Blockly.Events.disable();
    try {
      this.workspace.clear();
      this.ensureStartBlock();
    } finally {
      Blockly.Events.enable();
    }
  }

  public onChange(listener: (meta: WorkspaceChangeMeta) => void): () => void {
    this.changeListeners.add(listener);
    return () => {
      this.changeListeners.delete(listener);
    };
  }

  public resize(): void {
    if (this.isDisposed) return;
    Blockly.svgResize(this.workspace);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.container.classList.remove('blockly-locked');
    this.resizeObserver.disconnect();
    this.changeListeners.clear();
    this.workspace.dispose();
  }

  private ensureStartBlock(): void {
    const existing = this.getStartBlock();
    if (existing) {
      existing.setDeletable(false);
      return;
    }

    const startBlock = this.workspace.newBlock(START_BLOCK_TYPE);
    startBlock.initSvg();
    startBlock.render();
    startBlock.moveBy(28, 28);
    startBlock.setDeletable(false);
  }
}
