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

describe('ProgressStore (Etapa 4.3 / M6)', () => {
  it('salva estrelas preservando a maior pontuação conquistada', () => {
    const store = new ProgressStore(createFakeStorage());

    store.saveStars('level-01', 3);
    expect(store.load().starsByLevel['level-01']).toBe(3);

    // Nova tentativa com 2 estrelas não deve rebaixar 3 estrelas já ganhas
    store.saveStars('level-01', 2);
    expect(store.load().starsByLevel['level-01']).toBe(3);
  });

  it('salva e recupera workspace Blockly, mudo e última fase', () => {
    const store = new ProgressStore(createFakeStorage());
    const sampleState = { blocks: { blocks: [{ type: 'quando_executar' }] } };

    store.saveWorkspace('level-02', sampleState);
    store.saveMuted(true);
    store.saveLastLevelId('level-02');

    const loaded = store.load();
    expect(loaded.muted).toBe(true);
    expect(loaded.lastLevelId).toBe('level-02');
    expect(store.getWorkspace('level-02')).toEqual(sampleState);
  });

  it('recupera graciosamente caso o JSON salvo esteja corrompido', () => {
    const fake = createFakeStorage();
    fake.setItem('gatinho_aventureiro_progress_v1', '{invalid-json');
    const store = new ProgressStore(fake);

    expect(store.load()).toEqual({
      starsByLevel: {},
      workspacesByLevel: {},
      muted: false,
    });
  });
});
