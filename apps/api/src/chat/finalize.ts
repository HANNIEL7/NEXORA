import { ActionDraft, CHAT_CONTEXT_SOURCE_KEYS, ChatSettings, ProductCard, RawReply, Reply, Snapshot } from './chat.types';
import { CHAT_CONTEXT_SOURCE_LABELS } from './context-selection';

const short = (n: string) => n.split(' (')[0];

/** Transforma a resposta crua (motor local ou LLM) em algo seguro: só produtos/ações que existem, quantidades limitadas. */
export function finalize(raw: RawReply, snap: Snapshot, settings: ChatSettings, engine: Reply['engine']): Reply {
  const sources = new Set(snap.availableSources ?? CHAT_CONTEXT_SOURCE_KEYS);
  const hasInventory = sources.has('estoque');
  const hasForecast = sources.has('previsao');
  const hasBoth = hasInventory && hasForecast;
  const byId = new Map(snap.rows.map((r) => [r.productId, r]));
  const uniq = <T>(xs: T[]) => [...new Set(xs)];
  const cardIds = uniq([...raw.productIds, ...raw.actions.map((a) => a.productId)]).filter((id) => byId.has(id)).slice(0, 4);
  const cards: ProductCard[] = cardIds.map((id) => {
    const r = byId.get(id)!;
    return {
      productId: id, name: r.name, sku: r.sku,
      ...(hasBoth ? { status: r.status, coverageDays: r.coverageDays, suggestedOrder: r.suggestedOrder } : {}),
      ...(hasInventory || hasForecast ? { unit: r.unit } : {}),
      ...(hasInventory ? { currentStock: r.currentStock } : {}),
      ...(hasForecast ? { dailyDemand: r.dailyDemand } : {}),
    };
  });
  const seen = new Set<string>();
  const actions: ActionDraft[] = settings.quickActions
    ? raw.actions.flatMap((a) => {
        const r = byId.get(a.productId);
        if (!r || seen.has(a.productId) || r.suggestedOrder <= 0) return []; // o motor diz que não há necessidade → descarta
        seen.add(a.productId);
        const cap = Math.max(1, Math.ceil(r.suggestedOrder * 1.5)); // o modelo nunca pode inflar um pedido além de 150% da sugestão
        const qty = Number.isInteger(a.quantity) && (a.quantity as number) > 0 ? Math.min(a.quantity as number, cap) : r.suggestedOrder;
        return [{ type: 'replenish' as const, productId: a.productId, quantity: qty, label: `Emitir pedido de ${short(r.name)} (${qty} ${r.unit})` }];
      }).slice(0, 3)
    : [];
  const allowedLabels = new Set<string>([...sources].map((source) => CHAT_CONTEXT_SOURCE_LABELS[source]));
  const responseSources = raw.sources.filter((source) => allowedLabels.has(source));
  return {
    text: raw.text, cards, actions,
    sources: raw.sources.length ? responseSources : snap.availableSources ? [] : ['Estoque atual'],
    confidence: hasForecast ? Math.round(snap.accuracy) : undefined,
    engine,
  };
}
