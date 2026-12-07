import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { addDays, today } from '../common/constants';
import { DailySale, Product } from '../database/entities';

const DOW = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(DailySale) private sales: Repository<DailySale>,
    @InjectRepository(Product) private products: Repository<Product>,
  ) {}

  private range(days: number, offset = 0) {
    const to = addDays(today(), -offset);
    return { from: addDays(to, -(days - 1)), to };
  }

  private async totals(businessId: string, from: string, to: string) {
    const r = await this.sales.createQueryBuilder('s')
      .select('COALESCE(SUM(s.revenue),0)', 'revenue').addSelect('COALESCE(SUM(s.quantity),0)', 'qty').addSelect('COALESCE(SUM(s.baskets),0)', 'baskets')
      .where('s.businessId = :businessId AND s.date >= :from AND s.date <= :to', { businessId, from, to }).getRawOne();
    return { revenue: Number(r.revenue), qty: Number(r.qty), baskets: Number(r.baskets) };
  }

  async summary(businessId: string, days = 30) {
    const cur = this.range(days);
    const prev = { from: addDays(cur.from, -days), to: addDays(cur.from, -1) };
    const [a, b] = await Promise.all([this.totals(businessId, cur.from, cur.to), this.totals(businessId, prev.from, prev.to)]);
    const top = (await this.top(businessId, days, 1))[0];
    const pct = (x: number, y: number) => (y > 0 ? (x / y - 1) * 100 : 0);
    const ticket = a.baskets ? a.revenue / a.baskets : 0;
    const ticketPrev = b.baskets ? b.revenue / b.baskets : 0;
    return {
      days, revenue: a.revenue, revenueVsPrevPct: pct(a.revenue, b.revenue),
      avgTicket: ticket, avgTicketVsPrevPct: pct(ticket, ticketPrev),
      volume: a.qty, volumePerDay: a.qty / days, volumeVsPrevPct: pct(a.qty, b.qty),
      leader: top ? { name: top.name, units: top.quantity } : null,
    };
  }

  /** Série diária do período atual + período imediatamente anterior (para a linha tracejada do gráfico). */
  async daily(businessId: string, days = 30, metric: 'revenue' | 'quantity' = 'revenue') {
    const cur = this.range(days);
    const prevFrom = addDays(cur.from, -days);
    const rows = await this.sales.createQueryBuilder('s')
      .select('s.date', 'date').addSelect(metric === 'revenue' ? 'SUM(s.revenue)' : 'SUM(s.quantity)', 'v')
      .where('s.businessId = :businessId AND s.date >= :from AND s.date <= :to', { businessId, from: prevFrom, to: cur.to })
      .groupBy('s.date').getRawMany();
    const map = new Map<string, number>(rows.map((r) => [r.date as string, Number(r.v)]));
    return Array.from({ length: days }, (_, i) => {
      const date = addDays(cur.from, i);
      return { date, current: +(map.get(date) ?? 0).toFixed(2), previous: +(map.get(addDays(date, -days)) ?? 0).toFixed(2) };
    });
  }

  async top(businessId: string, days = 30, limit = 5) {
    const { from, to } = this.range(days);
    const [rows, products, total] = await Promise.all([
      this.sales.createQueryBuilder('s').select('s.productId', 'productId').addSelect('SUM(s.quantity)', 'quantity').addSelect('SUM(s.revenue)', 'revenue')
        .where('s.businessId = :businessId AND s.date >= :from AND s.date <= :to', { businessId, from, to }).groupBy('s.productId').orderBy('revenue', 'DESC').getRawMany(),
      this.products.find({ where: { businessId } }),
      this.totals(businessId, from, to),
    ]);
    const byId = new Map(products.map((p) => [p.id, p]));
    return rows.slice(0, limit).map((r, i) => ({
      rank: i + 1, productId: r.productId as string, name: byId.get(r.productId)?.name ?? '—',
      quantity: Number(r.quantity), revenue: Number(r.revenue), sharePct: total.revenue ? (Number(r.revenue) / total.revenue) * 100 : 0,
      totalProducts: rows.length,
    }));
  }

  /** Produtos parados: há ≥ 10 dias sem nenhuma venda e com estoque. */
  async slow(businessId: string) {
    const products = await this.products.find({ where: { businessId } });
    const last = await this.sales.createQueryBuilder('s').select('s.productId', 'productId').addSelect('MAX(s.date)', 'last').where('s.businessId = :businessId', { businessId }).groupBy('s.productId').getRawMany();
    const lastMap = new Map<string, string>(last.map((r) => [r.productId, r.last]));
    const t = new Date(today() + 'T12:00:00Z').getTime();
    const items = products
      .map((p) => {
        const l = lastMap.get(p.id);
        const daysIdle = l ? Math.round((t - new Date(l + 'T12:00:00Z').getTime()) / 86_400_000) : 999;
        return { productId: p.id, name: p.name, stock: p.currentStock, unit: p.unit, daysIdle, tiedCapital: p.currentStock * p.cost, price: p.price, cost: p.cost, marginPct: p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0, action: daysIdle >= 18 ? 'promover' : 'combo' };
      })
      .filter((x) => x.daysIdle >= 10 && x.stock > 0)
      .sort((a, b) => b.daysIdle - a.daysIdle);
    return { items: items.slice(0, 6), tiedCapital: items.reduce((a, x) => a + x.tiedCapital, 0) };
  }

  /** Concentração do faturamento por dia da semana → insight de escala/reposição. */
  async insight(businessId: string, days = 30) {
    const { from, to } = this.range(days);
    const rows = await this.sales.createQueryBuilder('s').select('s.date', 'date').addSelect('SUM(s.revenue)', 'rev')
      .where('s.businessId = :businessId AND s.date >= :from AND s.date <= :to', { businessId, from, to }).groupBy('s.date').getRawMany();
    const byDow = Array(7).fill(0);
    rows.forEach((r) => (byDow[new Date(r.date + 'T12:00:00Z').getUTCDay()] += Number(r.rev)));
    const total = byDow.reduce((a, b) => a + b, 0) || 1;
    const ranked = byDow.map((v, i) => ({ i, share: (v / total) * 100 })).sort((a, b) => b.share - a.share);
    const [d1, d2] = ranked;
    const pair = [d1, d2].sort((a, b) => a.i - b.i);
    return {
      title: `Pico de Vendas Identificado: ${(d1.share + d2.share).toFixed(0)}% do faturamento concentrado entre ${DOW[pair[0].i]} e ${DOW[pair[1].i]}`,
      detail: `${DOW[d1.i][0].toUpperCase() + DOW[d1.i].slice(1)} e ${DOW[d2.i]} lideram as vendas dos últimos ${days} dias. Sugerimos reforçar a reposição das gôndolas na véspera e manter mais caixas abertos nesses dias.`,
      topDays: [DOW[d1.i], DOW[d2.i]],
    };
  }

  async exportCsv(businessId: string, days = 30) {
    const d = await this.daily(businessId, days, 'revenue');
    return '\uFEFF' + ['Data;Faturamento atual;Periodo anterior', ...d.map((r) => `${r.date};${r.current};${r.previous}`)].join('\n');
  }
}
