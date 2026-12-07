import { describe, expect, it } from 'vitest';
import { dayMonth, greeting, money, signedPct } from './format';

describe('format', () => {
  it('formata moeda em reais', () => expect(money(12450).replace(/\s/g, ' ')).toBe('R$ 12.450,00'));
  it('percentual com sinal e vírgula decimal', () => { expect(signedPct(12.5)).toBe('+12,5%'); expect(signedPct(-3.24)).toBe('-3,2%'); expect(signedPct(18, 0)).toBe('+18%'); });
  it('data curta em português', () => expect(dayMonth('2026-10-27')).toBe('27 Out'));
  it('saudação por horário', () => { expect(greeting(new Date(2026, 0, 1, 9))).toBe('Bom dia'); expect(greeting(new Date(2026, 0, 1, 15))).toBe('Boa tarde'); expect(greeting(new Date(2026, 0, 1, 21))).toBe('Boa noite'); });
});
