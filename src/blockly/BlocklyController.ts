import * as Blockly from 'blockly';
import * as ptBr from 'blockly/msg/pt-br';
import type { BlockTypeId, LevelTheme, PythonProjection } from '../types';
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

interface BlocklyBiomeVisualSpec {
  themeName: string;
  workspaceBackgroundColour: string;
  toolboxBackgroundColour: string;
  toolboxForegroundColour: string;
  flyoutBackgroundColour: string;
  flyoutForegroundColour: string;
  scrollbarColour: string;
  gridColour: string;
  insertionMarkerColour: string;
  selectedGlowColour: string;
}

const BLOCKLY_BIOME_SPECS: Record<LevelTheme, BlocklyBiomeVisualSpec> = {
  meadow: {
    themeName: 'gatinho_zelos_meadow',
    workspaceBackgroundColour: '#fdf9f1',
    toolboxBackgroundColour: '#f5efe4',
    toolboxForegroundColour: '#2c2a29',
    flyoutBackgroundColour: '#f5efe4',
    flyoutForegroundColour: '#2c2a29',
    scrollbarColour: '#d5c7b2',
    gridColour: '#dfd2bc',
    insertionMarkerColour: '#0ea5e9',
    selectedGlowColour: '#0ea5e9',
  },
  park: {
    themeName: 'gatinho_zelos_park',
    workspaceBackgroundColour: '#fef7ec',
    toolboxBackgroundColour: '#f9efe0',
    toolboxForegroundColour: '#2f261d',
    flyoutBackgroundColour: '#f9efe0',
    flyoutForegroundColour: '#2f261d',
    scrollbarColour: '#d8be98',
    gridColour: '#e5cda9',
    insertionMarkerColour: '#f59e0b',
    selectedGlowColour: '#f59e0b',
  },
  beach: {
    themeName: 'gatinho_zelos_beach',
    workspaceBackgroundColour: '#fdf8ec',
    toolboxBackgroundColour: '#f4edd9',
    toolboxForegroundColour: '#262c36',
    flyoutBackgroundColour: '#f4edd9',
    flyoutForegroundColour: '#262c36',
    scrollbarColour: '#cbb994',
    gridColour: '#d9ccb0',
    insertionMarkerColour: '#0ea5e9',
    selectedGlowColour: '#0ea5e9',
  },
  night: {
    themeName: 'gatinho_zelos_night',
    workspaceBackgroundColour: '#182238',
    toolboxBackgroundColour: '#1f2d47',
    toolboxForegroundColour: '#eef4ff',
    flyoutBackgroundColour: '#223250',
    flyoutForegroundColour: '#eef4ff',
    scrollbarColour: '#4b6491',
    gridColour: '#2b3d60',
    insertionMarkerColour: '#5ce1e6',
    selectedGlowColour: '#ffd43b',
  },
};

let localeConfigured = false;
const cachedThemes = new Map<LevelTheme, Blockly.Theme>();

function ensureBlocklySetup(theme: LevelTheme = 'meadow'): Blockly.Theme {
  if (!localeConfigured) {
    Blockly.setLocale(ptBr as unknown as Record<string, string>);
    localeConfigured = true;
  }

  registerMvpBlocks();

  const existing = cachedThemes.get(theme);
  if (existing) {
    return existing;
  }

  const spec = BLOCKLY_BIOME_SPECS[theme];
  const created = Blockly.Theme.defineTheme(spec.themeName, {
    name: spec.themeName,
    base: Blockly.Themes.Zelos,
    componentStyles: {
      workspaceBackgroundColour: spec.workspaceBackgroundColour,
      toolboxBackgroundColour: spec.toolboxBackgroundColour,
      toolboxForegroundColour: spec.toolboxForegroundColour,
      flyoutBackgroundColour: spec.flyoutBackgroundColour,
      flyoutForegroundColour: spec.flyoutForegroundColour,
      flyoutOpacity: 0.96,
      scrollbarColour: spec.scrollbarColour,
      insertionMarkerColour: spec.insertionMarkerColour,
      insertionMarkerOpacity: 0.45,
      selectedGlowColour: spec.selectedGlowColour,
      selectedGlowOpacity: 0.9,
    },
    fontStyle: {
      family: 'Nunito, system-ui, sans-serif',
      weight: '700',
      size: 12,
    },
  });

  cachedThemes.set(theme, created);
  return created;
}

export interface WorkspaceChangeMeta {
  playSnap: boolean;
}

export interface BlocklyControllerOptions {
  allowedBlocks?: BlockTypeId[];
  toolboxGrouped?: boolean;
  initialTheme?: LevelTheme;
  onWorkspaceChange?: (meta: WorkspaceChangeMeta) => void;
  onBlockHover?: (blockId: string | null) => void;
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
  private currentTheme: LevelTheme;
  private readonly resizeObserver: ResizeObserver;
  private readonly changeListeners = new Set<(meta: WorkspaceChangeMeta) => void>();
  private readonly onBlockHover?: (blockId: string | null) => void;
  private detachHoverListeners: (() => void) | null = null;
  private hoveredBlockId: string | null = null;
  private isLocked = false;
  private isDisposed = false;
  private highlightedBlockId: string | null = null;

  constructor(container: HTMLElement, options: BlocklyControllerOptions = {}) {
    this.container = container;
    this.currentTheme = options.initialTheme ?? 'meadow';
    ensureBlocklySetup(this.currentTheme);
    this.allowedBlocks = [...(options.allowedBlocks ?? DEFAULT_ALLOWED_BLOCKS)];
    this.toolboxGrouped = Boolean(options.toolboxGrouped);
    this.onBlockHover = options.onBlockHover;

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
    const theme = ensureBlocklySetup(this.currentTheme);
    const gridColour = BLOCKLY_BIOME_SPECS[this.currentTheme].gridColour;
    const isNarrow = this.container.clientWidth > 0 && this.container.clientWidth < 500;
    const ws = Blockly.inject(this.container, {
      renderer: 'zelos',
      theme,
      toolbox,
      trashcan: true,
      sounds: false,
      grid: {
        spacing: 22,
        length: 2,
        colour: gridColour,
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
    this.attachHoverListeners(ws);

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

  private attachHoverListeners(ws: Blockly.WorkspaceSvg): void {
    this.detachHoverListeners?.();
    this.detachHoverListeners = null;

    if (!this.onBlockHover) return;

    const svg = ws.getParentSvg();
    if (!svg) return;

    const resolveBlockId = (target: EventTarget | null): string | null => {
      if (!(target instanceof Element)) return null;
      const blockEl = target.closest('[data-id]');
      if (!blockEl) return null;
      const candidateId = blockEl.getAttribute('data-id');
      if (!candidateId) return null;
      const block = ws.getBlockById(candidateId);
      if (!block || block.type === START_BLOCK_TYPE) return null;
      return candidateId;
    };

    const emitHover = (nextId: string | null) => {
      if (this.isDisposed || this.workspace !== ws) return;
      if (nextId === this.hoveredBlockId) return;
      this.hoveredBlockId = nextId;
      this.onBlockHover?.(nextId);
    };

    const handleMouseOver = (event: MouseEvent) => {
      emitHover(resolveBlockId(event.target));
    };

    const handleMouseOut = (event: MouseEvent) => {
      emitHover(resolveBlockId(event.relatedTarget));
    };

    const handleMouseLeave = () => {
      emitHover(null);
    };

    svg.addEventListener('mouseover', handleMouseOver);
    svg.addEventListener('mouseout', handleMouseOut);
    svg.addEventListener('mouseleave', handleMouseLeave);

    this.detachHoverListeners = () => {
      svg.removeEventListener('mouseover', handleMouseOver);
      svg.removeEventListener('mouseout', handleMouseOut);
      svg.removeEventListener('mouseleave', handleMouseLeave);
    };
  }

  private updateGridColour(colour: string): void {
    const svg = this.workspace.getParentSvg();
    if (!svg) return;
    const gridLines = svg.querySelectorAll('pattern[id^="blocklyGridPattern"] line');
    for (const line of gridLines) {
      line.setAttribute('stroke', colour);
    }
  }

  /**
   * Atualiza dinamicamente o tema visual do workspace Blockly conforme o bioma da fase
   * (incluindo o Modo Noturno Aventureiro em fases `night`).
   */
  public setThemeMode(theme: LevelTheme): void {
    if (this.isDisposed) return;
    this.currentTheme = theme;
    const nextTheme = ensureBlocklySetup(theme);
    this.workspace.setTheme(nextTheme);
    this.updateGridColour(BLOCKLY_BIOME_SPECS[theme].gridColour);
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
    this.highlightedBlockId = null;
    this.detachHoverListeners?.();
    this.detachHoverListeners = null;
    if (this.hoveredBlockId !== null) {
      this.hoveredBlockId = null;
      this.onBlockHover?.(null);
    }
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

    if (this.highlightedBlockId) {
      const prevBlock = this.workspace.getBlockById(this.highlightedBlockId);
      prevBlock?.getSvgRoot()?.classList.remove('blockly-exec-highlight');
    }

    this.workspace.highlightBlock(blockId);
    this.highlightedBlockId = blockId;

    if (blockId) {
      const nextBlock = this.workspace.getBlockById(blockId);
      nextBlock?.getSvgRoot()?.classList.add('blockly-exec-highlight');
    }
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
    this.highlightedBlockId = null;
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
    this.highlightedBlockId = null;
    if (this.hoveredBlockId !== null) {
      this.hoveredBlockId = null;
      this.onBlockHover?.(null);
    }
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
    this.highlightedBlockId = null;
    this.detachHoverListeners?.();
    this.detachHoverListeners = null;
    if (this.hoveredBlockId !== null) {
      this.hoveredBlockId = null;
      this.onBlockHover?.(null);
    }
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
