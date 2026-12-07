import { ProductForecastRow } from '../forecast/forecast.service';
import { CalendarContext } from '../common/calendar';

export { Profile, COVER_TARGET_DAYS } from '../common/constants';
import type { Profile } from '../common/constants';

export const CHAT_CONTEXT_SOURCE_KEYS = ['vendas', 'estoque', 'calendario', 'previsao'] as const;
export type ChatContextSource = typeof CHAT_CONTEXT_SOURCE_KEYS[number];

export interface Snapshot {
  today: string;
  calendar: CalendarContext;
  profile: Profile;
  targetDays: number;
  accuracy: number;
  trendPct: number;
  peakDays: string[]; // "às sextas", "aos sábados"
  rows: ProductForecastRow[];
  sales30: { revenue: number; vsPrevPct: number; volume: number };
  top: { productId: string; name: string; quantity: number; revenue: number; sharePct: number }[];
  slow: { productId: string; name: string; stock: number; unit: string; daysIdle: number; tiedCapital: number }[];
  tiedCapital: number;
  availableSources?: ChatContextSource[];
  focusProductId?: string;
}

export interface ActionDraft { type: 'replenish'; productId: string; quantity: number; label: string }

/** Resposta "crua" (do motor local ou do LLM), antes da validação. */
export interface RawReply {
  text: string;
  productIds: string[];
  actions: { productId: string; quantity?: number }[];
  sources: string[];
}

export interface ProductCard {
  productId: string; name: string; sku: string; status?: string; unit?: string;
  currentStock?: number; coverageDays?: number; dailyDemand?: number; suggestedOrder?: number;
}

export interface Reply {
  text: string;
  cards: ProductCard[];
  actions: ActionDraft[];
  sources: string[];
  confidence?: number;
  engine: 'ia-generativa' | 'motor-local';
}

export interface ChatSettings { tone: 'direto' | 'analitico'; showConfidence: boolean; showSources: boolean; quickActions: boolean }
