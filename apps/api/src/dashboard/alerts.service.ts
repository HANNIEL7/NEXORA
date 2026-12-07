import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DismissedAlert } from '../database/entities';
import { ForecastService } from '../forecast/forecast.service';
import { SalesService } from '../sales/sales.service';

export type AlertType = 'ruptura' | 'oportunidade' | 'sem_giro';
export interface AlertItem { key: string; type: AlertType; severity: 'alta' | 'media' | 'baixa'; title: string; message: string; productId?: string; action: 'repor' | 'ver_lista' | 'promocao'; }

/** Os alertas são DERIVADOS dos dados (previsão + vendas) — não ficam guardados; só as dispensas do usuário. */
@Injectable()
export class AlertsService {
  constructor(
    private forecast: ForecastService,
    private sales: SalesService,
    @InjectRepository(DismissedAlert) private dismissed: Repository<DismissedAlert>,
  ) {}

  async list(businessId: string): Promise<AlertItem[]> {
    const [rows, slow, dismissed] = await Promise.all([
      this.forecast.getRows(businessId, 7), this.sales.slow(businessId), this.dismissed.find({ where: { businessId } }),
    ]);
    const skip = new Set(dismissed.map((d) => d.alertKey));
    const out: AlertItem[] = [];
    for (const r of rows.filter((x) => x.status === 'critico' && x.inTransit === 0).sort((a, b) => a.coverageDays - b.coverageDays)) {
      const days = Math.max(1, Math.floor(r.coverageDays));
      out.push({ key: `ruptura:${r.productId}`, type: 'ruptura', severity: 'alta', productId: r.productId, action: 'repor',
        title: `Risco de Ruptura — ${r.name.split(' (')[0]}`, message: `Pode zerar em ${days} ${days === 1 ? 'dia' : 'dias'} antes da entrega regular do distribuidor.` });
    }
    const rising = rows.filter((r) => r.trendPct > 15 && r.status !== 'critico').sort((a, b) => b.trendPct - a.trendPct).slice(0, 2);
    if (rising.length) {
      const pct = Math.round(rising.reduce((a, r) => a + r.trendPct, 0) / rising.length);
      out.push({ key: `oportunidade:${rising.map((r) => r.productId).join('+')}`, type: 'oportunidade', severity: 'media', action: 'ver_lista',
        title: `Oportunidade — ${rising.map((r) => r.name.split(' ')[0]).join(' & ')}`, message: `Procura deve subir cerca de ${pct}% nos próximos 7 dias.` });
    }
    for (const s of slow.items.slice(0, 2)) {
      out.push({ key: `sem_giro:${s.productId}`, type: 'sem_giro', severity: 'baixa', productId: s.productId, action: 'promocao',
        title: `Sem Giro — ${s.name.split(' (')[0]}`, message: `Sem registro de saída há ${s.daysIdle} dias no ponto de venda.` });
    }
    return out.filter((a) => !skip.has(a.key));
  }

  async dismiss(businessId: string, key: string) {
    if (!(await this.list(businessId)).some((a) => a.key === key)) throw new NotFoundException('Alerta não encontrado');
    await this.dismissed.save({ businessId, alertKey: key });
    return { ok: true };
  }
}
