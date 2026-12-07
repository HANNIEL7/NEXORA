import { describe, expect, it } from 'vitest';
import { nearestPointIndex, niceMax } from './LineChart';

describe('niceMax', () => {
  it.each([[1103, 1200], [138, 160], [95, 100], [260, 300], [0, 1], [7, 8]])('%s → %s', (v, expected) => expect(niceMax(v)).toBe(expected));
  it('nunca fica abaixo do valor', () => { for (const v of [3, 17, 101, 999, 4321]) expect(niceMax(v)).toBeGreaterThanOrEqual(v); });
});

describe('nearestPointIndex', () => {
  it('seleciona o ponto mais próximo e limita o ponteiro aos extremos do gráfico', () => {
    expect(nearestPointIndex(44, 3)).toBe(0);
    expect(nearestPointIndex(394, 3)).toBe(1);
    expect(nearestPointIndex(744, 3)).toBe(2);
    expect(nearestPointIndex(-20, 3)).toBe(0);
    expect(nearestPointIndex(900, 3)).toBe(2);
  });

  it('usa o único ponto quando a série tem apenas um valor', () => {
    expect(nearestPointIndex(400, 1)).toBe(0);
  });

  it('mapeia os pontos usando a largura disponível no celular', () => {
    expect(nearestPointIndex(44, 3, 300)).toBe(0);
    expect(nearestPointIndex(164, 3, 300)).toBe(1);
    expect(nearestPointIndex(284, 3, 300)).toBe(2);
  });
});
