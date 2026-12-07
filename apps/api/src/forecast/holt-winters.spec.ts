import { backtestAccuracy, fitHoltWinters, forecastHoltWinters } from './holt-winters';

/** série sintética: base 100 + tendência leve + sazonalidade semanal conhecida */
function synthetic(days: number) {
  const season = [-20, -10, -15, 0, 10, 40, 25]; // dom..sáb aproximado
  return Array.from({ length: days }, (_, i) => 100 + i * 0.2 + season[i % 7]);
}

describe('Holt-Winters', () => {
  it('rejeita histórico curto', () => {
    expect(() => fitHoltWinters([1, 2, 3])).toThrow();
  });
  it('captura a sazonalidade semanal', () => {
    const y = synthetic(120);
    const f = forecastHoltWinters(fitHoltWinters(y), 7);
    const maxIdx = f.reduce((best, p, i) => (p.value > f[best].value ? i : best), 0);
    const expected = synthetic(127).slice(120);
    const expectedMax = expected.indexOf(Math.max(...expected));
    expect(maxIdx).toBe(expectedMax);
  });
  it('tem alta acurácia em série regular', () => {
    expect(backtestAccuracy(synthetic(120))).toBeGreaterThan(95);
  });
  it('não considera ausência de vendas no período de teste como acurácia perfeita', () => {
    expect(backtestAccuracy(Array(120).fill(0))).toBe(0);
  });
  it('faixa de confiança sempre contém a previsão e nunca é negativa', () => {
    const f = forecastHoltWinters(fitHoltWinters(synthetic(90)), 15);
    f.forEach((p) => {
      expect(p.lower).toBeLessThanOrEqual(p.value);
      expect(p.upper).toBeGreaterThanOrEqual(p.value);
      expect(p.lower).toBeGreaterThanOrEqual(0);
    });
  });
});
