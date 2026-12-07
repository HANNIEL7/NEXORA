export type StockStatus = 'critico' | 'atencao' | 'saudavel' | 'excesso';
export type TrendLabel = 'forte_alta' | 'alta' | 'estavel' | 'queda';

/** Linha de previsão/estoque devolvida pela API (espelha ProductForecastRow do backend). */
export interface Row {
  productId: string; sku: string; name: string; brand: string; category: string; unit: string;
  dailyDemand: number; vsNormalPct: number; currentStock: number; minStock: number;
  coverageDays: number; status: StockStatus; trend: TrendLabel; trendPct: number;
  leadTimeDays: number; inTransit: number; price: number; cost: number;
  shortage: number; suggestedOrder: number; action: 'ajustar_pedido' | 'antecipar_compra' | 'manter' | 'criar_oferta'; accuracy: number;
}

export const STATUS_META: Record<StockStatus, { label: string; tone: 'danger' | 'warning' | 'success' | 'violet' }> = {
  critico: { label: 'Crítico', tone: 'danger' }, atencao: { label: 'Atenção', tone: 'warning' },
  saudavel: { label: 'Saudável', tone: 'success' }, excesso: { label: 'Excesso', tone: 'violet' },
};
export const TREND_META: Record<TrendLabel, { label: string; cls: string }> = {
  forte_alta: { label: '↑ Forte alta', cls: 'tone-success' }, alta: { label: '↑ Alta', cls: 'tone-success' },
  estavel: { label: '— Estável', cls: 'muted' }, queda: { label: '↓ Queda', cls: 'tone-danger' },
};
export const covText = (d: number) => (d >= 99 ? '99+ dias' : `${d.toFixed(1).replace('.', ',')} dias`);

/* ===== Nexora IA (chat) ===== */
export type ChatContextSource = 'vendas' | 'estoque' | 'calendario' | 'previsao';
export interface ChatCard { productId: string; name: string; sku: string; status?: StockStatus; unit?: string; currentStock?: number; coverageDays?: number; dailyDemand?: number; suggestedOrder?: number }
export interface ChatAct { id: string; label: string; status: 'pendente' | 'executada'; productId: string; quantity: number }
export interface ChatMsg { id: string; role: 'user' | 'assistant'; content: string; createdAt: string; cards: ChatCard[]; engine?: 'ia-generativa' | 'motor-local'; sources: string[]; confidence?: number; actions: ChatAct[] }
export interface ConvItem { id: string; title: string; pinned: boolean; updatedAt: string }
export interface AiSettings { profile: 'conservador' | 'equilibrado' | 'economico'; copilotEnabled: boolean; tone: 'direto' | 'analitico'; showConfidence: boolean; showSources: boolean; quickActions: boolean; retentionDays: number }
