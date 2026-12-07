import { addDays, statusFromInventory } from './constants';

describe('regras de estoque', () => {
  it.each([
    [1, 11, 10, 'critico'],
    [3, 11, 10, 'critico'],
    [3.1, 11, 10, 'atencao'],
    [3.4, 9, 10, 'atencao'],
    [5.9, 11, 10, 'atencao'],
    [6, 11, 10, 'saudavel'],
    [6.9, 9, 10, 'atencao'],
    [7, 9, 10, 'saudavel'],
    [30, 11, 10, 'saudavel'],
    [31, 11, 10, 'excesso'],
  ])('cobertura %s dias, estoque %s e mínimo %s → %s', (days, stock, minimum, expected) => {
    expect(statusFromInventory(days as number, stock as number, minimum as number)).toBe(expected);
  });
  it('addDays atravessa mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
