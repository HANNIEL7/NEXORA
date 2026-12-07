jest.mock('@nestjs/common', () => ({
  Injectable: () => (target: Function) => target,
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));
jest.mock('typeorm', () => ({
  MoreThanOrEqual: jest.fn(),
}));
jest.mock('../database/entities', () => ({
  AiSettings: class AiSettings {},
  DailySale: class DailySale {},
  Product: class Product {},
}));

import type { ProductDemand } from './forecast.service';
import { ForecastService } from './forecast.service';

describe('ForecastService coverage with replenishment in transit', () => {
  const service = Object.create(ForecastService.prototype) as ForecastService;
  const demand = (inTransit: number): ProductDemand => ({
    product: {
      id: 'product-1',
      sku: 'sku-1',
      name: 'Produto',
      brand: 'Marca',
      category: 'Mercearia',
      unit: 'un',
      currentStock: 10,
      minStock: 10,
      price: 5,
      cost: 3,
      leadTimeDays: 3,
      inTransit,
      businessId: 'business-1',
    } as ProductDemand['product'],
    history: Array(7).fill(10),
    points: Array.from({ length: 15 }, (_, index) => ({
      step: index + 1,
      value: 10,
      lower: 9,
      upper: 11,
    })),
    accuracy: 80,
    baseline: 10,
  });

  it.each([
    [0, 1, 'critico'],
    [30, 4, 'atencao'],
    [80, 9, 'saudavel'],
  ])('uses %s units in transit for %s days of coverage and status %s', (inTransit, coverage, status) => {
    const row = service.analyze(demand(inTransit as number), 7);

    expect(row.coverageDays).toBe(coverage);
    expect(row.status).toBe(status);
    expect(row.inTransit).toBe(inTransit);
  });
});
