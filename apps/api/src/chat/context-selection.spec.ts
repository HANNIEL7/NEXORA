import { fixtureSnapshot } from './fixtures';
import { selectChatContext } from './context-selection';

describe('chat context selection', () => {
  it('only includes the selected data categories in the snapshot', () => {
    const snapshot = selectChatContext(fixtureSnapshot(), ['previsao'], 'a');

    expect(snapshot.availableSources).toEqual(['previsao']);
    expect(snapshot.rows[0]).toMatchObject({ dailyDemand: 6, currentStock: 0, inTransit: 0, suggestedOrder: 0 });
    expect(snapshot.sales30).toEqual({ revenue: 0, vsPrevPct: 0, volume: 0 });
    expect(snapshot.calendar.weekday).toBe('');
    expect(snapshot.focusProductId).toBe('a');
  });

  it('preserves the full context by default for existing clients', () => {
    const snapshot = selectChatContext(fixtureSnapshot());

    expect(snapshot.availableSources).toEqual(['vendas', 'estoque', 'calendario', 'previsao']);
    expect(snapshot.rows[0].currentStock).toBe(15);
    expect(snapshot.sales30.revenue).toBe(22000);
  });

  it('does not expose a product focus if its data sources are disabled', () => {
    const snapshot = selectChatContext(fixtureSnapshot(), ['vendas'], 'a');

    expect(snapshot.rows).toEqual([]);
    expect(snapshot.focusProductId).toBeUndefined();
  });
});
