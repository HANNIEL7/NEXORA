import { calendarContext } from '../common/calendar';
import { ProductForecastRow } from '../forecast/forecast.service';
import { Snapshot } from './chat.types';

const row = (o: Partial<ProductForecastRow> & { productId: string; name: string }): ProductForecastRow => ({
  sku: '1', brand: 'Marca', category: 'Mercearia', unit: 'pct', dailyDemand: 6, vsNormalPct: 10, currentStock: 15, minStock: 30, coverageDays: 2.5, status: 'critico',
  trend: 'alta', trendPct: 20, leadTimeDays: 3, inTransit: 0, price: 10, cost: 7, shortage: -5, suggestedOrder: 100, action: 'ajustar_pedido', accuracy: 92, ...o,
});

/** Retrato de negócio fixo para testes (nenhum banco necessário). */
export function fixtureSnapshot(): Snapshot {
  return {
    today: '2026-11-25', calendar: calendarContext('2026-11-25'), profile: 'equilibrado', targetDays: 14, accuracy: 92, trendPct: 12, peakDays: ['às sextas', 'aos sábados'],
    rows: [
      row({ productId: 'a', name: 'Feijão Carioca Tipo 1 (1kg)', sku: '4092' }),
      row({ productId: 'b', name: 'Leite UHT Integral (1L)', unit: 'un', coverageDays: 3, currentStock: 24, suggestedOrder: 80 }),
      row({ productId: 'c', name: 'Café Torrado (500g)', status: 'atencao', coverageDays: 5, suggestedOrder: 30 }),
      row({ productId: 'd', name: 'Arroz Agulhinha (5kg)', status: 'saudavel', coverageDays: 18, suggestedOrder: 0, trendPct: 0, action: 'manter' }),
      row({ productId: 'e', name: 'Farinha de Trigo (1kg)', status: 'excesso', coverageDays: 62, suggestedOrder: 0, trendPct: -5, currentStock: 140 }),
    ],
    sales30: { revenue: 22000, vsPrevPct: 4.2, volume: 2800 },
    top: [{ productId: 'd', name: 'Arroz Agulhinha (5kg)', quantity: 140, revenue: 3850, sharePct: 17.3 }, { productId: 'a', name: 'Feijão Carioca Tipo 1 (1kg)', quantity: 290, revenue: 2600, sharePct: 11.7 }],
    slow: [{ productId: 'e', name: 'Farinha de Trigo (1kg)', stock: 140, unit: 'pct', daysIdle: 36, tiedCapital: 616 }], tiedCapital: 616,
  };
}
