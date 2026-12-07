import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { addDays, today } from '../common/constants';
import { Business, DailySale, Product, User } from './entities';

/** Gerador pseudoaleatório determinístico (mesma semente = mesmos dados → demo previsível). */
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Seed {
  sku: string; name: string; brand: string; category: string; unit: string;
  stock: number; min: number; price: number; cost: number; lead: number;
  base: number;       // venda média diária
  weekend: number;    // multiplicador de fim de semana (sex/sáb)
  trend: number;      // crescimento por dia
  slow?: boolean;     // produto parado (sem vendas recentes)
  lastSaleDaysAgo?: number;
  monthStart?: number; // bump de início de mês
  surge?: number;      // alta recente de demanda (rampa nos últimos 14 dias), ex.: 0.3 = +30%
}

const CATALOG: Seed[] = [
  { sku: '4092', name: 'Feijão Carioca Tipo 1 (1kg)', brand: 'Camil Alimentos', category: 'Mercearia', unit: 'pct', stock: 15, min: 30, price: 8.9, cost: 6.2, lead: 3, base: 6, weekend: 1.35, trend: 0.02, monthStart: 1.25, surge: 0.25 },
  { sku: '5512', name: 'Leite UHT Integral (1L)', brand: 'Piracanjuba', category: 'Laticínios', unit: 'un', stock: 24, min: 60, price: 4.5, cost: 3.2, lead: 2, base: 8, weekend: 1.3, trend: 0.02, monthStart: 1.15, surge: 0.15 },
  { sku: '3104', name: 'Café Torrado Tradicional (500g)', brand: 'Café Pilão', category: 'Matinais', unit: 'pct', stock: 18, min: 25, price: 18.9, cost: 13.4, lead: 4, base: 3.6, weekend: 1.25, trend: 0.01, surge: 0.1 },
  { sku: '2188', name: 'Arroz Agulhinha Tipo 1 (5kg)', brand: 'Tio João', category: 'Mercearia', unit: 'pct', stock: 84, min: 40, price: 27.9, cost: 21.0, lead: 4, base: 4.5, weekend: 1.1, trend: 0.0 },
  { sku: '1109', name: 'Óleo de Soja Refinado (900ml)', brand: 'Soya Alimentos', category: 'Mercearia', unit: 'un', stock: 115, min: 35, price: 7.9, cost: 5.6, lead: 3, base: 2.5, weekend: 1.0, trend: -0.01 },
  { sku: '8821', name: 'Farinha de Trigo Especial (1kg)', brand: 'Dona Benta', category: 'Mercearia', unit: 'pct', stock: 140, min: 30, price: 6.5, cost: 4.4, lead: 3, base: 2.2, weekend: 1.0, trend: -0.02, slow: true, lastSaleDaysAgo: 22 },
  { sku: '7712', name: 'Açúcar Refinado (1kg)', brand: 'União', category: 'Mercearia', unit: 'pct', stock: 65, min: 35, price: 5.2, cost: 3.6, lead: 3, base: 4.6, weekend: 1.2, trend: 0.0 },
  { sku: '9930', name: 'Detergente Líquido Neutro (500ml)', brand: 'Ypê Química', category: 'Limpeza', unit: 'un', stock: 52, min: 30, price: 2.9, cost: 1.8, lead: 5, base: 4.2, weekend: 1.05, trend: 0.0 },
  { sku: '6401', name: 'Azeite Extra Virgem (500ml)', brand: 'Gallo', category: 'Mercearia', unit: 'un', stock: 19, min: 12, price: 39.9, cost: 31.0, lead: 6, base: 1.2, weekend: 1.0, trend: -0.01, slow: true, lastSaleDaysAgo: 18 },
  { sku: '7003', name: 'Biscoito Recheado Chocolate (130g)', brand: 'Trakinas', category: 'Matinais', unit: 'un', stock: 65, min: 40, price: 3.9, cost: 2.5, lead: 4, base: 1.8, weekend: 1.1, trend: -0.01, slow: true, lastSaleDaysAgo: 14 },
  { sku: '3350', name: 'Sabão em Pó Concentrado (800g)', brand: 'Omo', category: 'Limpeza', unit: 'un', stock: 28, min: 20, price: 12.9, cost: 9.4, lead: 5, base: 1.4, weekend: 1.0, trend: 0.0, slow: true, lastSaleDaysAgo: 11 },
  { sku: '2750', name: 'Macarrão Espaguete (500g)', brand: 'Renata', category: 'Mercearia', unit: 'pct', stock: 96, min: 40, price: 4.8, cost: 3.1, lead: 3, base: 8.5, weekend: 1.15, trend: 0.01 },
  { sku: '4410', name: 'Refrigerante Cola (2L)', brand: 'Coca-Cola', category: 'Bebidas', unit: 'gf', stock: 40, min: 36, price: 9.9, cost: 7.2, lead: 2, base: 14, weekend: 1.5, trend: 0.02, surge: 0.35 },
  { sku: '5120', name: 'Água Mineral sem Gás (1,5L)', brand: 'Crystal', category: 'Bebidas', unit: 'gf', stock: 72, min: 48, price: 3.2, cost: 1.9, lead: 2, base: 16, weekend: 1.35, trend: 0.03, surge: 0.3 },
];

export const DEMO_EMAIL = 'jose@mercadinhosaojose.com.br';
export const DEMO_PASSWORD = 'nexora123';
export const HISTORY_DAYS = 120;

export async function seedDatabase(ds: DataSource) {
  const businessRepo = ds.getRepository(Business);
  if ((await businessRepo.count()) > 0) return;

  const business = await businessRepo.save({ name: 'Mercadinho São José', segment: 'Supermercado de bairro' });
  await ds.getRepository(User).save({
    name: 'José Silva', email: DEMO_EMAIL, role: 'Proprietário',
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10), businessId: business.id,
    onboardingDone: true, dataSource: 'demo',
  });

  await seedBusinessData(ds, business.id);
}

/** Cria catálogo + 120 dias de vendas para uma empresa (usado no seed inicial e no onboarding "demo"). */
export async function seedBusinessData(ds: DataSource, businessId: string) {
  if ((await ds.getRepository(Product).count({ where: { businessId } })) > 0) return;
  const business = { id: businessId };
  const rand = mulberry32(2026);
  const end = today();
  const sales: Partial<DailySale>[] = [];
  for (const c of CATALOG) {
    const product = await ds.getRepository(Product).save({
      sku: c.sku, name: c.name, brand: c.brand, category: c.category, unit: c.unit,
      currentStock: c.stock, minStock: c.min, price: c.price, cost: c.cost,
      leadTimeDays: c.lead, businessId: business.id,
    });
    for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
      const date = addDays(end, -i);
      if (c.slow && c.lastSaleDaysAgo !== undefined && i < c.lastSaleDaysAgo) continue; // parado
      const d = new Date(date + 'T12:00:00Z');
      const dow = d.getUTCDay();
      const dom = d.getUTCDate();
      let mult = 1;
      if (dow === 5 || dow === 6) mult *= c.weekend;
      if (dow === 0) mult *= 0.9;
      if (dom <= 6 && c.monthStart) mult *= c.monthStart;
      if (c.surge && i < 14) mult *= 1 + (c.surge * (14 - i)) / 14;
      const noise = 0.85 + rand() * 0.3;
      const qty = Math.max(0, Math.round((c.base + c.trend * (HISTORY_DAYS - i)) * mult * noise));
      if (qty === 0) continue;
      sales.push({
        productId: product.id, businessId: business.id, date, quantity: qty,
        revenue: +(qty * c.price).toFixed(2), baskets: Math.max(1, Math.round(qty / (1.6 + rand()))),
      });
    }
  }
  // inserção em lotes (SQLite limita variáveis por comando)
  for (let i = 0; i < sales.length; i += 200) {
    await ds.getRepository(DailySale).insert(sales.slice(i, i + 200));
  }
}
