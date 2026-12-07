import { Body, Controller, Get, Header, Param, Patch, Post, Query } from '@nestjs/common';
import { Auth, AuthPayload } from '../common/auth';
import { CountDto, CreateProductDto, ReplenishDto } from './dto';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private svc: InventoryService) {}

  @Get() list(@Auth() u: AuthPayload, @Query() q: any) {
    return this.svc.list(u.businessId, { search: q.search, category: q.category, status: q.status, sort: q.sort, page: Number(q.page) || 1, pageSize: Number(q.pageSize) || 8 });
  }
  @Get('summary') summary(@Auth() u: AuthPayload) { return this.svc.summary(u.businessId); }
  @Get('categories') categories(@Auth() u: AuthPayload) { return this.svc.categories(u.businessId); }
  @Get('orders') orders(@Auth() u: AuthPayload) { return this.svc.listOrders(u.businessId); }
  @Get('export.csv') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="estoque-nexora.csv"')
  exportCsv(@Auth() u: AuthPayload) { return this.svc.exportCsv(u.businessId); }
  @Post() create(@Auth() u: AuthPayload, @Body() dto: CreateProductDto) { return this.svc.create(u.businessId, dto); }
  @Patch(':id/count') count(@Auth() u: AuthPayload, @Param('id') id: string, @Body() dto: CountDto) { return this.svc.count(u.businessId, id, dto.currentStock); }
  @Post(':id/replenish') replenish(@Auth() u: AuthPayload, @Param('id') id: string, @Body() dto: ReplenishDto) { return this.svc.replenish(u.businessId, id, dto.quantity); }
  @Post('orders/:orderId/receive') receive(@Auth() u: AuthPayload, @Param('orderId') orderId: string) { return this.svc.receiveOrder(u.businessId, orderId); }
}
