import { describe, expect, it } from 'vitest';
import { easeInOutQuad, shortestAngleDeltaDeg } from './Animator3D';

describe('Animator3D helpers (Etapa 2.4)', () => {
  it('calcula menor delta angular evitando giros de 270 graus', () => {
    expect(shortestAngleDeltaDeg(0, 90)).toBe(90);
    expect(shortestAngleDeltaDeg(0, 270)).toBe(-90);
    expect(shortestAngleDeltaDeg(270, 0)).toBe(90);
    expect(shortestAngleDeltaDeg(90, 90)).toBe(0);
  });

  it('easeInOutQuad começa em 0, passa por 0.5 e termina em 1', () => {
    expect(easeInOutQuad(0)).toBe(0);
    expect(easeInOutQuad(0.5)).toBe(0.5);
    expect(easeInOutQuad(1)).toBe(1);
  });
});
