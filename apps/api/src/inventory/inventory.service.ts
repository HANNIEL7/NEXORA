import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product, PurchaseOrder } from '../database/entities';
import { ForecastService, ProductForecastRow } from '../forecast/forecast.service';
import { CreateProductDto } from './dto';

export interface InventoryQuery { search?: string; category?: string; status?: string; sort?: string; page?: number; pageSize?: number; }

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(Product) private products: Repository<Product>,
    @InjectRepository(PurchaseOrder) private orders: Repository<PurchaseOrder>,
    private forecast: ForecastService,
  ) {}

  async list(businessId: string, q: InventoryQuery) {
    let rows = await this.forecast.getRows(businessId, 15);
    if (q.search) {
      const s = q.search.toLowerCase();
      rows = rows.filter((r) => `${r.name} ${r.brand} ${r.sku}`.toLowerCase().includes(s));
    }
    if (q.category) rows = rows.filter((r) => r.category === q.category);
    if (q.status) rows = rows.filter((r) => r.status === q.status);
    const sorters: Record<string, (a: ProductForecastRow, b: ProductForecastRow) => number> = {
      cobertura: (a, b) => a.coverageDays - b.coverageDays,
      nome: (a, b) => a.name.localeCompare(b.name),
      estoque: (a, b) => b.currentStock - a.currentStock,
    };
    rows.sort(sorters[q.sort ?? 'cobertura'] ?? sorters.cobertura);
    const pageSize = Math.min(50, Math.max(1, q.pageSize ?? 8));
    const page = Math.max(1, q.page ?? 1);
    return { total: rows.length, page, pageSize, pages: Math.max(1, Math.ceil(rows.length / pageSize)), rows: rows.slice((page - 1) * pageSize, page * pageSize) };
  }

  async summary(businessId: string) {
    const [rows, products] = await Promise.all([this.forecast.getRows(businessId, 15), this.products.find({ where: { businessId } })]);
    const byId = new Map(products.map((p) => [p.id, p]));
    const immobilized = products.reduce((a, p) => a + p.currentStock * p.cost, 0);
    const finite = rows.filter((r) => r.coverageDays < 99);
    return {
      totalSkus: products.length,
      totalUnits: products.reduce((a, p) => a + p.currentStock, 0),
      critical: rows.filter((r) => r.status === 'critico').length,
      excess: rows.filter((r) => r.status === 'excesso').length,
      immobilizedValue: immobilized,
      avgCoverageDays: finite.length ? finite.reduce((a, r) => a + r.coverageDays, 0) / finite.length : 0,
      excessValue: rows.filter((r) => r.status === 'excesso').reduce((a, r) => a + r.currentStock * (byId.get(r.productId)?.cost ?? 0), 0),
    };
  }

  async categories(businessId: string) {
    const rows = await this.products.createQueryBuilder('p').select('DISTINCT p.category', 'category').where('p.businessId = :businessId', { businessId }).getRawMany();
    return rows.map((r) => r.category as string).sort();
  }

  async create(businessId: string, dto: CreateProductDto) {
    const dup = await this.products.findOne({ where: { businessId, sku: dto.sku } });
    if (dup) throw new BadRequestException('Já existe um produto com este SKU');
    const p = await this.products.save({ ...dto, unit: dto.unit ?? 'un', cost: dto.cost ?? dto.price * 0.7, leadTimeDays: dto.leadTimeDays ?? 3, businessId });
    this.forecast.invalidate(businessId);
    return p;
  }

  private async own(businessId: string, id: string) {
    const p = await this.products.findOne({ where: { id, businessId } });
    if (!p) throw new NotFoundException('Produto não encontrado');
    return p;
  }

  /** "Fazer inventário": o usuário informa a contagem real e o sistema ajusta. */
  async count(businessId: string, id: string, newStock: number) {
    const p = await this.own(businessId, id);
    p.currentStock = newStock;
    const saved = await this.products.save(p);
    this.forecast.invalidate(businessId);
    return saved;
  }

  /** Botão "Repor": cria pedido de compra. Sem quantidade, usa a sugestão calculada pela previsão. */
  async replenish(businessId: string, id: string, quantity?: number) {
    const p = await this.own(businessId, id);
    const row = (await this.forecast.getRows(businessId, 15)).find((r) => r.productId === id);
    const qty = quantity ?? row?.suggestedOrder ?? 0;
    if (qty <= 0) throw new BadRequestException('Não há necessidade de reposição para este produto');
    p.inTransit += qty;
    await this.products.save(p);
    this.forecast.invalidate(businessId);
    return this.orders.save({ productId: id, businessId, quantity: qty });
  }

  async listOrders(businessId: string) {
    const [orders, products] = await Promise.all([this.orders.find({ where: { businessId }, order: { createdAt: 'DESC' } }), this.products.find({ where: { businessId } })]);
    const byId = new Map(products.map((p) => [p.id, p]));
    return orders.map((o) => ({ ...o, productName: byId.get(o.productId)?.name ?? '—', unit: byId.get(o.productId)?.unit ?? 'un' }));
  }

  /** Marcar como recebido: sai de "a caminho" e entra no estoque. */
  async receiveOrder(businessId: string, orderId: string) {
    const o = await this.orders.findOne({ where: { id: orderId, businessId } });
    if (!o) throw new NotFoundException('Pedido não encontrado');
    if (o.status !== 'pendente') throw new BadRequestException('Pedido já finalizado');
    const p = await this.own(businessId, o.productId);
    p.currentStock += o.quantity;
    p.inTransit = Math.max(0, p.inTransit - o.quantity);
    await this.products.save(p);
    this.forecast.invalidate(businessId);
    o.status = 'recebido';
    return this.orders.save(o);
  }

  async exportCsv(businessId: string) {
    const { rows } = await this.list(businessId, { pageSize: 50 });
    const header = 'SKU;Produto;Marca;Categoria;Estoque;Minimo;Cobertura(dias);Status';
    const lines = rows.map((r) => [r.sku, r.name, r.brand, r.category, r.currentStock, r.minStock, r.coverageDays.toFixed(1), r.status].join(';'));
    return '\uFEFF' + [header, ...lines].join('\n');
  }
}
