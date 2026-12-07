import { Controller, Get, Query } from '@nestjs/common';
import { Auth, AuthPayload } from '../common/auth';
import { addDays, today } from '../common/constants';
import { ForecastService } from './forecast.service';
import { InsightsService } from './insights.service';

function horizonOf(v?: string) { const n = Number(v); return [7, 15, 30].includes(n) ? n : 15; }

@Controller('forecast')
export class ForecastController {
  constructor(private forecast: ForecastService, private insights: InsightsService) {}

  /** KPIs + série do gráfico "Projeção Comparativa de Demanda" (histórico real + previsão + faixa de confiança). */
  @Get('overview')
  async overview(@Auth() u: AuthPayload, @Query('horizon') h?: string, @Query('category') category?: string, @Query('productId') productId?: string) {
    const horizon = horizonOf(h);
    const filtered = !!(category || productId);
    let rows = await this.forecast.getRows(u.businessId, horizon);
    if (category) rows = rows.filter((r) => r.category === category);
    if (productId) rows = rows.filter((r) => r.productId === productId);
    const t = await this.forecast.getAggregate(u.businessId, { category, productId });
    const histDays = 14;
    const hist = t.history.slice(-histDays);
    const next = t.points.slice(0, horizon);
    const nextSum = next.reduce((a, p) => a + p.value, 0);
    const prevSum = t.history.slice(-horizon).reduce((a, b) => a + b, 0);
    const peak = next.reduce((b, p) => (p.value > b.value ? p : b), next[0]);
    const end = today();
    return {
      horizon,
      kpis: {
        estimatedDemandPct: prevSum > 0 ? (nextSum / prevSum - 1) * 100 : 0,
        accuracy: t.accuracy,
        overloadItems: rows.filter((r) => r.status === 'critico').length,
      },
      chart: {
        history: hist.map((v, i) => ({ date: addDays(end, -(histDays - 1 - i)), value: v })),
        forecast: next.map((p) => ({ date: addDays(end, p.step), value: +p.value.toFixed(1), lower: +p.lower.toFixed(1), upper: +p.upper.toFixed(1) })),
        peak: { date: addDays(end, peak.step), value: Math.round(peak.value) },
      },
      filtered,
      trigger: filtered ? null : await this.demandTrigger(u.businessId, horizon),
    };
  }

  /** Tabela "Previsão Detalhada por Produto". */
  @Get('products')
  async products(@Auth() u: AuthPayload, @Query('horizon') h?: string, @Query('category') category?: string, @Query('productId') productId?: string, @Query('sort') sort = 'cobertura', @Query('limit') limit = '5') {
    let rows = await this.forecast.getRows(u.businessId, horizonOf(h));
    if (category) rows = rows.filter((r) => r.category === category);
    if (productId) rows = rows.filter((r) => r.productId === productId);
    const sorters: Record<string, (a: any, b: any) => number> = {
      cobertura: (a, b) => a.coverageDays - b.coverageDays,
      demanda: (a, b) => b.dailyDemand - a.dailyDemand,
      nome: (a, b) => a.name.localeCompare(b.name),
    };
    rows.sort(sorters[sort] ?? sorters.cobertura);
    return { total: rows.length, rows: rows.slice(0, Math.max(1, Number(limit) || 5)) };
  }

  @Get('insight')
  insight(@Auth() u: AuthPayload, @Query('horizon') h?: string) {
    return this.insights.getInsight(u.businessId, horizonOf(h) === 30 ? 7 : horizonOf(h));
  }

  /** "Gatilho de Demanda": explica o pico previsto por causas que o modelo detecta nos dados. */
  private async demandTrigger(businessId: string, horizon: number) {
    const ins = await this.insights.getInsight(businessId, Math.min(horizon, 7));
    return { text: ins.body, source: ins.source };
  }
}
