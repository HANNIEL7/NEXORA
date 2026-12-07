import { CHAT_CONTEXT_SOURCE_KEYS } from './chat.types';
import type { ChatContextSource, Snapshot } from './chat.types';

export const CHAT_CONTEXT_SOURCE_LABELS: Record<ChatContextSource, string> = {
  vendas: 'Vendas (120 dias)',
  estoque: 'Estoque atual',
  calendario: 'Calendário comercial',
  previsao: 'Previsão de demanda',
};

const EMPTY_CALENDAR = {
  weekday: '',
  dayOfMonth: 0,
  businessDay: 0,
  fifthBusinessDay: '',
  daysToFifth: 0,
};

export function selectChatContext(snapshot: Snapshot, requested?: ChatContextSource[], focusProductId?: string): Snapshot {
  const selected = CHAT_CONTEXT_SOURCE_KEYS.filter((source) => requested?.includes(source) ?? true);
  const enabled = new Set(selected);
  const hasSales = enabled.has('vendas');
  const hasInventory = enabled.has('estoque');
  const hasCalendar = enabled.has('calendario');
  const hasForecast = enabled.has('previsao');
  const rows = hasInventory || hasForecast
    ? snapshot.rows.map((row) => ({
      ...row,
      ...(hasInventory ? {} : { currentStock: 0, minStock: 0, inTransit: 0, price: 0, cost: 0, leadTimeDays: 0 }),
      ...(hasForecast ? {} : { dailyDemand: 0, vsNormalPct: 0, trend: 'estavel' as const, trendPct: 0, coverageDays: 0, status: 'saudavel' as const, accuracy: 0 }),
      ...(hasInventory && hasForecast ? {} : { shortage: 0, suggestedOrder: 0, action: 'manter' as const }),
    }))
    : [];
  const focusIsAvailable = focusProductId && (hasInventory || hasForecast) && snapshot.rows.some((row) => row.productId === focusProductId);

  return {
    ...snapshot,
    today: hasCalendar ? snapshot.today : '',
    calendar: hasCalendar ? snapshot.calendar : EMPTY_CALENDAR,
    profile: hasForecast ? snapshot.profile : 'equilibrado',
    targetDays: hasForecast ? snapshot.targetDays : 0,
    accuracy: hasForecast ? snapshot.accuracy : 0,
    trendPct: hasForecast ? snapshot.trendPct : 0,
    peakDays: hasForecast ? snapshot.peakDays : [],
    rows,
    sales30: hasSales ? snapshot.sales30 : { revenue: 0, vsPrevPct: 0, volume: 0 },
    top: hasSales ? snapshot.top : [],
    slow: hasSales && hasInventory ? snapshot.slow : [],
    tiedCapital: hasSales && hasInventory ? snapshot.tiedCapital : 0,
    availableSources: selected,
    focusProductId: focusIsAvailable ? focusProductId : undefined,
  };
}
