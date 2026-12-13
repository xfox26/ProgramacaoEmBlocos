import { describe, expect, it } from 'vitest';
import { ProgressStore, type StorageLike } from './ProgressStore';

function createFakeStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe('ProgressStore (Etapa 4.3 / M6 / 12.2)', () => {
  it('salva estrelas preservando a maior pontuação conquistada e mantém Hardcore separado', () => {
    const store = new ProgressStore(createFakeStorage());

    store.saveStars('level-01', 3);
    expect(store.load().starsByLevel['level-01']).toBe(3);

    // Nova tentativa com 2 estrelas não deve rebaixar 3 estrelas já ganhas
    store.saveStars('level-01', 2);
    expect(store.load().starsByLevel['level-01']).toBe(3);

    // Estrelas Hardcore são salvas em mapa separado
    store.saveHardcoreStars('level-01', 2);
    expect(store.load().hardcoreStarsByLevel['level-01']).toBe(2);
    store.saveHardcoreStars('level-01', 3);
    expect(store.load().hardcoreStarsByLevel['level-01']).toBe(3);
    store.saveHardcoreStars('level-01', 2);
    expect(store.load().hardcoreStarsByLevel['level-01']).toBe(3);
  });

  it('salva e recupera workspace Blockly, código Python Hardcore, agrupamento da toolbox, modo, mudo e última fase', () => {
    const store = new ProgressStore(createFakeStorage());
    const sampleState = { blocks: { blocks: [{ type: 'quando_executar' }] } };

    expect(store.load().toolboxGrouped).toBe(false);

    store.saveWorkspace('level-02', sampleState);
    store.savePythonCode('level-02', 'move_forward()\nturn_right()');
    store.saveCodingMode('python_hardcore');
    store.saveToolboxGrouped(true);
    store.saveMuted(true);
    store.saveLastLevelId('level-02');

    const loaded = store.load();
    expect(loaded.muted).toBe(true);
    expect(loaded.sfxEnabled).toBe(false);
    expect(loaded.musicEnabled).toBe(false);
    expect(loaded.codingMode).toBe('python_hardcore');
    expect(loaded.toolboxGrouped).toBe(true);
    expect(loaded.lastLevelId).toBe('level-02');
    expect(store.getWorkspace('level-02')).toEqual(sampleState);
    expect(store.getPythonCode('level-02')).toBe('move_forward()\nturn_right()');

    store.saveSfxEnabled(true);
    store.saveMusicEnabled(false);
    store.saveGraphicsQuality('low');
    store.saveExecutionSpeed('fast');
    const updated = store.load();
    expect(updated.sfxEnabled).toBe(true);
    expect(updated.musicEnabled).toBe(false);
    expect(updated.muted).toBe(false);
    expect(updated.graphicsQuality).toBe('low');
    expect(updated.executionSpeed).toBe('fast');
  });

  it('recupera graciosamente caso o JSON salvo esteja corrompido', () => {
    const fake = createFakeStorage();
    fake.setItem('gatinho_aventureiro_progress_v1', '{invalid-json');
    const store = new ProgressStore(fake);

    expect(store.load()).toEqual({
      starsByLevel: {},
      hardcoreStarsByLevel: {},
      workspacesByLevel: {},
      pythonCodeByLevel: {},
      codingMode: 'blocks',
      toolboxGrouped: false,
      muted: false,
      sfxEnabled: true,
      musicEnabled: true,
      graphicsQuality: 'high',
      executionSpeed: 'normal',
    });
  });
});
