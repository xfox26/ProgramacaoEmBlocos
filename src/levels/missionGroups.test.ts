import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, groupLevelsByBlock } from './index';

describe('groupLevelsByBlock (Etapa 5.1 / 11.3)', () => {
  it('agrupa todas as fases disponíveis nos Blocos A–G na ordem curricular', () => {
    const groups = groupLevelsByBlock(ALL_LEVELS);
    expect(groups.map((g) => g.meta.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);

    const groupA = groups.find((g) => g.meta.id === 'A');
    const groupB = groups.find((g) => g.meta.id === 'B');
    const groupC = groups.find((g) => g.meta.id === 'C');
    const groupD = groups.find((g) => g.meta.id === 'D');
    const groupE = groups.find((g) => g.meta.id === 'E');
    const groupF = groups.find((g) => g.meta.id === 'F');
    const groupG = groups.find((g) => g.meta.id === 'G');

    expect(groupA?.levels.map((l) => l.missionCode)).toEqual([
      'A.1',
      'A.2',
      'A.3',
      'A.4',
      'A.5',
    ]);
    expect(groupB?.levels.map((l) => l.missionCode)).toEqual([
      'B.1',
      'B.2',
      'B.3',
      'B.4',
      'B.5',
      'B.6',
      'B.7',
    ]);
    expect(groupC?.levels.map((l) => l.missionCode)).toEqual([
      'C.1',
      'C.2',
      'C.3',
      'C.4',
      'C.5',
      'C.6',
      'C.7',
    ]);
    expect(groupD?.levels.map((l) => l.missionCode)).toEqual([
      'D.1',
      'D.2',
      'D.3',
      'D.4',
      'D.5',
    ]);
    expect(groupE?.levels.map((l) => l.missionCode)).toEqual([
      'E.1',
      'E.2',
      'E.3',
      'E.4',
      'E.5',
      'E.6',
    ]);
    expect(groupF?.levels.map((l) => l.missionCode)).toEqual([
      'F.1',
      'F.2',
      'F.3',
      'F.4',
      'F.5',
    ]);
    expect(groupG?.levels.map((l) => l.missionCode)).toEqual([
      'G.1',
      'G.2',
      'G.3',
      'G.4',
      'G.5',
      'G.6',
      'G.7',
      'G.8',
      'G.9',
      'G.10',
      'G.11',
      'G.12',
      'G.★',
    ]);
  });
});
