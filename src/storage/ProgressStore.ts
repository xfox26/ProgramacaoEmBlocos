import type { CodingMode, StarRating } from '../types';

export const PROGRESS_STORAGE_KEY = 'gatinho_aventureiro_progress_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredProgress {
  starsByLevel: Record<string, StarRating>;
  hardcoreStarsByLevel: Record<string, StarRating>;
  workspacesByLevel: Record<string, Record<string, unknown>>;
  pythonCodeByLevel: Record<string, string>;
  codingMode: CodingMode;
  toolboxGrouped: boolean;
  muted: boolean;
  lastLevelId?: string;
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function resolveDefaultStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return createMemoryStorage();
}

function createEmptyProgress(): StoredProgress {
  return {
    starsByLevel: {},
    hardcoreStarsByLevel: {},
    workspacesByLevel: {},
    pythonCodeByLevel: {},
    codingMode: 'blocks',
    toolboxGrouped: false,
    muted: false,
  };
}

/**
 * Persistência de estrelas (Blocos e Hardcore separadas), última solução Blockly/Python
 * e preferências em localStorage (M6 / Etapa 12.2).
 */
export class ProgressStore {
  private readonly storage: StorageLike;
  private readonly key: string;

  constructor(storage: StorageLike = resolveDefaultStorage(), key = PROGRESS_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  public load(): StoredProgress {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return createEmptyProgress();
      const parsed = JSON.parse(raw) as Partial<StoredProgress>;
      return {
        starsByLevel: parsed.starsByLevel ?? {},
        hardcoreStarsByLevel: parsed.hardcoreStarsByLevel ?? {},
        workspacesByLevel: parsed.workspacesByLevel ?? {},
        pythonCodeByLevel: parsed.pythonCodeByLevel ?? {},
        codingMode: parsed.codingMode === 'python_hardcore' ? 'python_hardcore' : 'blocks',
        toolboxGrouped: Boolean(parsed.toolboxGrouped),
        muted: Boolean(parsed.muted),
        lastLevelId: typeof parsed.lastLevelId === 'string' ? parsed.lastLevelId : undefined,
      };
    } catch {
      return createEmptyProgress();
    }
  }

  public saveStars(levelId: string, stars: StarRating): StoredProgress {
    const current = this.load();
    const prev = current.starsByLevel[levelId] ?? 0;
    current.starsByLevel[levelId] = Math.max(prev, stars) as StarRating;
    this.persist(current);
    return current;
  }

  public saveHardcoreStars(levelId: string, stars: StarRating): StoredProgress {
    const current = this.load();
    const prev = current.hardcoreStarsByLevel[levelId] ?? 0;
    current.hardcoreStarsByLevel[levelId] = Math.max(prev, stars) as StarRating;
    this.persist(current);
    return current;
  }

  public saveWorkspace(levelId: string, workspaceJson: Record<string, unknown>): void {
    const current = this.load();
    current.workspacesByLevel[levelId] = workspaceJson;
    this.persist(current);
  }

  public getWorkspace(levelId: string): Record<string, unknown> | undefined {
    return this.load().workspacesByLevel[levelId];
  }

  public savePythonCode(levelId: string, code: string): void {
    const current = this.load();
    current.pythonCodeByLevel[levelId] = code;
    this.persist(current);
  }

  public getPythonCode(levelId: string): string | undefined {
    return this.load().pythonCodeByLevel[levelId];
  }

  public saveCodingMode(mode: CodingMode): void {
    const current = this.load();
    current.codingMode = mode;
    this.persist(current);
  }

  public saveToolboxGrouped(grouped: boolean): void {
    const current = this.load();
    current.toolboxGrouped = grouped;
    this.persist(current);
  }

  public saveMuted(muted: boolean): void {
    const current = this.load();
    current.muted = muted;
    this.persist(current);
  }

  public saveLastLevelId(levelId: string): void {
    const current = this.load();
    current.lastLevelId = levelId;
    this.persist(current);
  }

  public clearAll(): void {
    this.storage.removeItem(this.key);
  }

  private persist(data: StoredProgress): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(data));
    } catch {
      // Ignora erro de cota cheia em ambientes restritos
    }
  }
}
