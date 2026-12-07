import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { addDays, statusFromInventory, StockStatus, targetDaysFor, today } from '../common/constants';
import { AiSettings, DailySale, Product } from '../database/entities';
import { backtestAccuracy, fitHoltWinters, forecastHoltWinters, ForecastPoint, weekdayIndex } from './holt-winters';

const HISTORY_WINDOW = 120; // dias de histórico usados no treino
const MAX_HORIZON = 30;
const CACHE_TTL_MS = 5 * 60_000;

export interface ProductDemand {
  product: Product;
  history: number[];
  points: ForecastPoint[];
  accuracy: number;
  baseline: number;
}

export interface BusinessDemand {
  dates: string[];
  products: ProductDemand[];
  total: { history: number[]; points: ForecastPoint[]; accuracy: number; weekdayIdx: number[] };
}

export type TrendLabel = 'forte_alta' | 'alta' | 'estavel' | 'queda';

export interface ProductForecastRow {
  productId: string; sku: string; name: string; brand: string; category: string; unit: string;
  dailyDemand: number; vsNormalPct: number; currentStock: number; minStock: number;
  coverageDays: number; status: StockStatus; trend: TrendLabel; trendPct: number;
  leadTimeDays: number; inTransit: number; price: number; cost: number;
  shortage: number; suggestedOrder: number; action: 'ajustar_pedido' | 'antecipar_compra' | 'manter' | 'criar_oferta';
  accuracy: number;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

@Injectable()
export class ForecastService {
  private cache = new Map<string, { at: number; value: BusinessDemand }>();

  constructor(
    @InjectRepository(Product) private products: Repository<Product>,
    @InjectRepository(DailySale) private sales: Repository<DailySale>,
    @InjectRepository(AiSettings) private aiSettings: Repository<AiSettings>,
  ) {}

  invalidate(businessId: string) { this.cache.delete(businessId); }

  /** Carrega vendas, preenche dias sem venda com 0 e ajusta um modelo por produto + um para o total. */
  async getDemand(businessId: string): Promise<BusinessDemand> {
    const hit = this.cache.get(businessId);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

    const end = today();
    const start = addDays(end, -(HISTORY_WINDOW - 1));
    const dates = Array.from({ length: HISTORY_WINDOW }, (_, i) => addDays(start, i));
    const index = new Map(dates.map((d, i) => [d, i]));

    const [products, rows] = await Promise.all([
      this.products.find({ where: { businessId } }),
      this.sales.find({ where: { businessId, date: MoreThanOrEqual(start) } }),
    ]);

    const byProduct = new Map<string, number[]>(products.map((p) => [p.id, Array(HISTORY_WINDOW).fill(0)]));
    const totalHistory: number[] = Array(HISTORY_WINDOW).fill(0);
    for (const r of rows) {
      const i = index.get(r.date);
      const arr = byProduct.get(r.productId);
      if (i === undefined || !arr) continue;
      arr[i] += r.quantity;
      totalHistory[i] += r.quantity;
    }

    const demands: ProductDemand[] = products.map((product) => {
      const history = byProduct.get(product.id)!;
      const model = fitHoltWinters(history);
      return {
        product, history,
        points: forecastHoltWinters(model, MAX_HORIZON),
        accuracy: backtestAccuracy(history),
        baseline: avg(history.slice(-60)),
      };
    });

    const totalModel = fitHoltWinters(totalHistory);
    const value: BusinessDemand = {
      dates, products: demands,
      total: {
        history: totalHistory,
        points: forecastHoltWinters(totalModel, MAX_HORIZON),
        accuracy: backtestAccuracy(totalHistory),
        weekdayIdx: weekdayIndex(dates, totalHistory),
      },
    };
    this.cache.set(businessId, { at: Date.now(), value });
    return value;
  }

  /** Transforma a previsão bruta em linhas de negócio (cobertura, status, ação recomendada). */
  analyze(pd: ProductDemand, horizon: number, targetDays = 14): ProductForecastRow {
    const p = pd.product;
    const next = pd.points.slice(0, horizon);
    const dailyDemand = avg(next.map((x) => x.value));
    const nearDemand = avg(pd.points.slice(0, 7).map((x) => x.value));
    const last7 = avg(pd.history.slice(-7));
    const trendPct = last7 > 0.05 ? (nearDemand / last7 - 1) * 100 : 0;
    const vsNormalPct = pd.baseline > 0.05 ? (dailyDemand / pd.baseline - 1) * 100 : 0;
    const coverageDays = nearDemand > 0.05 ? Math.min(99, (p.currentStock + p.inTransit) / nearDemand) : 99;
    const status = statusFromInventory(coverageDays, p.currentStock, p.minStock);
    const leadDemand = pd.points.slice(0, p.leadTimeDays).reduce((a, x) => a + x.value, 0);
    const shortage = p.currentStock + p.inTransit - leadDemand;
    const suggestedOrder = Math.max(0, Math.ceil(nearDemand * (p.leadTimeDays + targetDays) - p.currentStock - p.inTransit));
    const trend: TrendLabel = trendPct > 25 ? 'forte_alta' : trendPct > 8 ? 'alta' : trendPct < -8 ? 'queda' : 'estavel';
    const action = status === 'critico' ? 'ajustar_pedido' : status === 'atencao' ? 'antecipar_compra' : status === 'excesso' ? 'criar_oferta' : 'manter';
    return {
      productId: p.id, sku: p.sku, name: p.name, brand: p.brand, category: p.category, unit: p.unit,
      dailyDemand, vsNormalPct, currentStock: p.currentStock, minStock: p.minStock,
      coverageDays, status, trend, trendPct, shortage, suggestedOrder, action, accuracy: pd.accuracy,
      leadTimeDays: p.leadTimeDays, inTransit: p.inTransit, price: p.price, cost: p.cost,
    };
  }

  /** Série agregada (total, por categoria ou por produto): soma históricos e ajusta um modelo próprio. */
  async getAggregate(businessId: string, filter: { productId?: string; category?: string } = {}) {
    const d = await this.getDemand(businessId);
    if (!filter.productId && !filter.category) return d.total;
    const subset = d.products.filter((p) => (!filter.productId || p.product.id === filter.productId) && (!filter.category || p.product.category === filter.category));
    const history = d.dates.map((_, i) => subset.reduce((a, p) => a + p.history[i], 0));
    return { history, points: forecastHoltWinters(fitHoltWinters(history), MAX_HORIZON), accuracy: backtestAccuracy(history), weekdayIdx: weekdayIndex(d.dates, history) };
  }

  async getRows(businessId: string, horizon = 15): Promise<ProductForecastRow[]> {
    const [d, settings] = await Promise.all([this.getDemand(businessId), this.aiSettings.findOne({ where: { businessId } })]);
    const target = targetDaysFor(settings?.profile);
    return d.products.map((pd) => this.analyze(pd, horizon, target));
  }
}
