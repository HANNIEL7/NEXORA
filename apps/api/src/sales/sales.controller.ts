import { Controller, Get, Header, Query } from '@nestjs/common';
import { Auth, AuthPayload } from '../common/auth';
import { SalesService } from './sales.service';

const daysOf = (v?: string) => ([1, 7, 30, 90, 365].includes(Number(v)) ? Number(v) : 30);

@Controller('sales')
export class SalesController {
  constructor(private svc: SalesService) {}
  @Get('summary') summary(@Auth() u: AuthPayload, @Query('days') d?: string) { return this.svc.summary(u.businessId, daysOf(d)); }
  @Get('daily') daily(@Auth() u: AuthPayload, @Query('days') d?: string, @Query('metric') m?: string) { return this.svc.daily(u.businessId, Math.max(7, daysOf(d)), m === 'quantity' ? 'quantity' : 'revenue'); }
  @Get('top') top(@Auth() u: AuthPayload, @Query('days') d?: string) { return this.svc.top(u.businessId, daysOf(d), 5); }
  @Get('slow') slow(@Auth() u: AuthPayload) { return this.svc.slow(u.businessId); }
  @Get('insight') insight(@Auth() u: AuthPayload, @Query('days') d?: string) { return this.svc.insight(u.businessId, Math.max(7, daysOf(d))); }
  @Get('export.csv') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="vendas-nexora.csv"')
  exportCsv(@Auth() u: AuthPayload, @Query('days') d?: string) { return this.svc.exportCsv(u.businessId, Math.max(7, daysOf(d))); }
}
