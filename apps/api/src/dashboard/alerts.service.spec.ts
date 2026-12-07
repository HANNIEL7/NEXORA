jest.mock('@nestjs/common', () => ({
  Injectable: () => (target: Function) => target,
  NotFoundException: class NotFoundException extends Error {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));
jest.mock('../database/entities', () => ({
  DismissedAlert: class DismissedAlert {},
}));
jest.mock('../forecast/forecast.service', () => ({ ForecastService: class ForecastService {} }));
jest.mock('../sales/sales.service', () => ({ SalesService: class SalesService {} }));

import type { ProductForecastRow } from '../forecast/forecast.service';
import { AlertsService } from './alerts.service';

describe('AlertsService pending replenishments', () => {
  const row = (productId: string, inTransit: number): ProductForecastRow => ({
    productId,
    sku: productId,
    name: productId,
    brand: 'Marca',
    category: 'Mercearia',
    unit: 'un',
    dailyDemand: 1,
    vsNormalPct: 0,
    currentStock: 1,
    minStock: 2,
    coverageDays: 1,
    status: 'critico',
    trend: 'estavel',
    trendPct: 0,
    leadTimeDays: 3,
    inTransit,
    price: 5,
    cost: 3,
    shortage: 0,
    suggestedOrder: 5,
    action: 'ajustar_pedido',
    accuracy: 80,
  });

  it('does not repeat a rupture alert while replenishment is in transit', async () => {
    const service = Object.assign(Object.create(AlertsService.prototype), {
      forecast: { getRows: jest.fn().mockResolvedValue([row('scheduled', 10), row('unscheduled', 0)]) },
      sales: { slow: jest.fn().mockResolvedValue({ items: [] }) },
      dismissed: { find: jest.fn().mockResolvedValue([]) },
    }) as AlertsService;

    const alerts = await service.list('business-1');

    expect(alerts.filter((alert) => alert.type === 'ruptura').map((alert) => alert.productId)).toEqual(['unscheduled']);
  });
});
