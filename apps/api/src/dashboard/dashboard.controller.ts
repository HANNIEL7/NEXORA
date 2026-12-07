import { Controller, Delete, Get, Param, Query } from '@nestjs/common';
import { Auth, AuthPayload } from '../common/auth';
import { addDays, today } from '../common/constants';
import { ForecastService } from '../forecast/forecast.service';
import { InsightsService } from '../forecast/insights.service';
import { InventoryService } from '../inventory/inventory.service';
import { SalesService } from '../sales/sales.service';
import { AlertsService } from './alerts.service';

/** Mostra variedade: 1 ruptura, 1 oportunidade, 1 sem giro (nessa ordem); completa com o que sobrar até 3. */
function pickAttention<T extends { type: string; key: string }>(alerts: T[], max = 3): T[] {
  const firsts = ['ruptura', 'oportunidade', 'sem_giro'].map((t) => alerts.find((a) => a.type === t)).filter((a): a is T => !!a);
  const rest = alerts.filter((a) => !firsts.includes(a));
  return [...firsts, ...rest].slice(0, max);
}

@Controller()
export class DashboardController {
  constructor(private sales: SalesService, private inventory: InventoryService, private forecast: ForecastService, private insights: InsightsService, private alerts: AlertsService) {}

  /** Uma única chamada alimenta a tela inicial inteira. */
  @Get('dashboard')
  async dashboard(@Auth() u: AuthPayload, @Query('days') d?: string, @Query('chart') c?: string) {
    const days = [1, 7, 30, 90].includes(Number(d)) ? Number(d) : 30;
    const chartDays = [7, 30, 90].includes(Number(c)) ? Number(c) : 30;
    const [salesSummary, inv, rows, demand, insight, alerts, daily] = await Promise.all([
      this.sales.summary(u.businessId, days), this.inventory.summary(u.businessId), this.forecast.getRows(u.businessId, 7),
      this.forecast.getDemand(u.businessId), this.insights.getInsight(u.businessId, 7), this.alerts.list(u.businessId),
      this.sales.daily(u.businessId, chartDays, 'quantity'),
    ]);
    const end = today();
    const priority = { critico: 0, atencao: 1, saudavel: 2, excesso: 3 } as const;
    return {
      kpis: {
        revenue: salesSummary.revenue, revenueVsPrevPct: salesSummary.revenueVsPrevPct,
        totalUnits: inv.totalUnits, criticalItems: inv.critical,
        demandForecastPct: insight.trendPct,
        alerts: alerts.length, urgentAlerts: alerts.filter((a) => a.severity === 'alta').length,
      },
      chart: {
        history: daily.map((x) => ({ date: x.date, value: x.current })),
        forecast: demand.total.points.slice(0, 7).map((p) => ({ date: addDays(end, p.step), value: +p.value.toFixed(1) })),
        accuracy: demand.total.accuracy,
      },
      insight,
      stock: rows
        .filter((r) => (r.status === 'critico' || r.status === 'atencao') && r.inTransit === 0)
        .sort((a, b) => priority[a.status] - priority[b.status] || a.coverageDays - b.coverageDays)
        .slice(0, 4),
      attention: pickAttention(alerts),
      lastCount: 'Ontem, 19:30',
    };
  }

  @Get('alerts') list(@Auth() u: AuthPayload) { return this.alerts.list(u.businessId); }
  @Delete('alerts/:key') dismiss(@Auth() u: AuthPayload, @Param('key') key: string) { return this.alerts.dismiss(u.businessId, key); }
}
