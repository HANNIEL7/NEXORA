import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Auth, AuthPayload } from '../common/auth';
import { DailySale, Product } from '../database/entities';
import { ForecastService } from '../forecast/forecast.service';
import { AiSettingsService, UpdateAiSettingsDto } from './ai-settings.service';

@Controller('ai')
export class AiController {
  constructor(
    private settings: AiSettingsService, private forecast: ForecastService,
    @InjectRepository(Product) private products: Repository<Product>,
    @InjectRepository(DailySale) private sales: Repository<DailySale>,
  ) {}

  @Get('settings') get(@Auth() u: AuthPayload) { return this.settings.get(u.businessId); }
  @Put('settings') update(@Auth() u: AuthPayload, @Body() dto: UpdateAiSettingsDto) { return this.settings.update(u.businessId, dto); }
  @Post('settings/reset') reset(@Auth() u: AuthPayload) { return this.settings.reset(u.businessId); }

  /** "Analisar agora": descarta o cache e refaz os modelos com os dados mais recentes. */
  @Post('analyze')
  async analyze(@Auth() u: AuthPayload) {
    this.forecast.invalidate(u.businessId);
    const t0 = Date.now();
    const d = await this.forecast.getDemand(u.businessId);
    return { ok: true, products: d.products.length, accuracy: d.total.accuracy, tookMs: Date.now() - t0, at: new Date().toISOString() };
  }

  /** Aba "Dados": o que o motor realmente tem à disposição (sem integrações simuladas). */
  @Get('data-summary')
  async dataSummary(@Auth() u: AuthPayload) {
    const [skus, agg, d] = await Promise.all([
      this.products.count({ where: { businessId: u.businessId } }),
      this.sales.createQueryBuilder('s').select('MIN(s.date)', 'first').addSelect('MAX(s.date)', 'last').addSelect('COUNT(DISTINCT s.date)', 'days').where('s.businessId = :b', { b: u.businessId }).getRawOne(),
      this.forecast.getDemand(u.businessId),
    ]);
    const recent = d.products.filter((p) => p.history.slice(-14).some((v) => v > 0)).length;
    return { skus, firstSale: agg?.first ?? null, lastSale: agg?.last ?? null, daysWithSales: Number(agg?.days ?? 0), accuracy: d.total.accuracy, completenessPct: skus ? (recent / skus) * 100 : 0 };
  }
}
