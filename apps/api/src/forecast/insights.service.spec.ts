jest.mock('@nestjs/common', () => ({
  Injectable: () => (target: Function) => target,
  Logger: class Logger {},
}));
jest.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
}));
jest.mock('./forecast.service', () => ({
  ForecastService: class ForecastService {},
}));

import { InsightsService } from './insights.service';

describe('InsightsService without sales history', () => {
  it('reports that data is needed instead of inventing a stable trend or peak days', async () => {
    const forecast = {
      getDemand: jest.fn().mockResolvedValue({
        total: {
          history: Array(120).fill(0),
          points: Array.from({ length: 30 }, (_, index) => ({ step: index + 1, value: 0 })),
          accuracy: 0,
          weekdayIdx: Array(7).fill(1),
        },
      }),
      getRows: jest.fn(),
    };
    const service = Object.assign(Object.create(InsightsService.prototype), {
      forecast,
      config: { get: jest.fn() },
    }) as InsightsService;

    const insight = await service.getInsight('business-1');

    expect(insight.headline).toBe('Aguardando histórico de vendas');
    expect(insight.confidence).toBe(0);
    expect(insight.recommendations).toEqual([]);
    expect(forecast.getRows).not.toHaveBeenCalled();
  });
});
