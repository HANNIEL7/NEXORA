jest.mock('@nestjs/common', () => ({
  Controller: () => (target: Function) => target,
  Delete: () => () => undefined,
  Get: () => () => undefined,
  Param: () => () => undefined,
  Query: () => () => undefined,
}));
jest.mock('../common/auth', () => ({
  Auth: () => () => undefined,
}));
jest.mock('../forecast/forecast.service', () => ({ ForecastService: class ForecastService {} }));
jest.mock('../forecast/insights.service', () => ({ InsightsService: class InsightsService {} }));
jest.mock('../inventory/inventory.service', () => ({ InventoryService: class InventoryService {} }));
jest.mock('../sales/sales.service', () => ({ SalesService: class SalesService {} }));
jest.mock('./alerts.service', () => ({ AlertsService: class AlertsService {} }));

import type { AuthPayload } from '../common/auth';
import type { ProductForecastRow } from '../forecast/forecast.service';
import { DashboardController } from './dashboard.controller';

describe('DashboardController stock priorities', () => {
  const row = (productId: string, status: ProductForecastRow['status'], inTransit: number, coverageDays: number): ProductForecastRow => ({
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
    coverageDays,
    status,
    trend: 'estavel',
    trendPct: 0,
    leadTimeDays: 3,
    inTransit,
    price: 5,
    cost: 3,
    shortage: 0,
    suggestedOrder: 5,
    action: 'manter',
    accuracy: 80,
  });

  it('omits products with a pending order and products that no longer need replenishment', async () => {
    const controller = Object.assign(Object.create(DashboardController.prototype), {
      sales: {
        summary: jest.fn().mockResolvedValue({ revenue: 0, revenueVsPrevPct: 0 }),
        daily: jest.fn().mockResolvedValue([]),
      },
      inventory: { summary: jest.fn().mockResolvedValue({ totalUnits: 10, critical: 1 }) },
      forecast: {
        getRows: jest.fn().mockResolvedValue([
          row('critical', 'critico', 0, 1),
          row('scheduled', 'saudavel', 20, 8),
          row('healthy', 'saudavel', 0, 10),
        ]),
        getDemand: jest.fn().mockResolvedValue({ total: { points: [], accuracy: 80 } }),
      },
      insights: { getInsight: jest.fn().mockResolvedValue({ trendPct: 0 }) },
      alerts: { list: jest.fn().mockResolvedValue([]) },
    }) as DashboardController;

    const result = await controller.dashboard({ businessId: 'business-1' } as AuthPayload);

    expect(result.stock.map((item) => item.productId)).toEqual(['critical']);
  });
});
