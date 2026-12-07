import { CHAT_CONTEXT_SOURCE_KEYS, ChatContextSource, ChatSettings, RawReply, Snapshot } from './chat.types';
import { CHAT_CONTEXT_SOURCE_LABELS } from './context-selection';

/**
 * MOTOR LOCAL DO CHAT — responde com os números reais do negócio, sem depender de nenhum serviço externo.
 * Serve de plano B quando não há chave de IA (ou quando ela falha) e também como "gabarito" para testes.
 */
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const money = (v: number) => brl.format(v).replace(/\u00a0/g, ' ');
const short = (name: string) => name.split(' (')[0];
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const join = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

export type Intent = 'produto' | 'comprar' | 'estoque' | 'parados' | 'vendas' | 'previsao' | 'resumo';

export function detectIntent(question: string, snap: Snapshot): { intent: Intent; productId?: string } {
  const q = norm(question);
  if (snap.focusProductId && /\b(esse|essa|ele|ela|dele|dela)\b/.test(q)) return { intent: 'produto', productId: snap.focusProductId };
  const words = q.split(/[^a-z0-9]+/).filter(Boolean);
  const hit = snap.rows.find((r) => {
    const tok = norm(short(r.name)).split(' ').find((t) => t.length >= 4);
    return !!tok && words.some((w) => w.length <= tok.length + 2 && w.startsWith(tok.slice(0, Math.min(5, tok.length))));
  });
  if (hit) return { intent: 'produto', productId: hit.productId };
  if (/(compr|pedi|repor|reposic|ruptura|falta|acab|urgente|critic|abastec)/.test(q)) return { intent: 'comprar' };
  if (/(parad|giro|encalh|sem movimento|sem venda|baixo giro)/.test(q)) return { intent: 'parados' };
  if (/(vend|fatur|receita|lucro|mais vendid|ranking)/.test(q)) return { intent: 'vendas' };
  if (/(previs|demanda|tendenc|proximos dias|semana que vem|futuro|projec)/.test(q)) return { intent: 'previsao' };
  if (/(estoque|inventario|saldo|quantas unidades|quantidade disponivel)/.test(q)) return { intent: 'estoque' };
  return { intent: 'resumo' };
}

function trendSentence(s: Snapshot, includeCalendar: boolean) {
  const t = Math.abs(s.trendPct).toFixed(0);
  const base = Math.abs(s.trendPct) < 5 ? `A demanda total segue estável nos próximos 7 dias (${s.trendPct >= 0 ? '+' : '−'}${t}%)` : `A demanda total prevista ${s.trendPct > 0 ? 'sobe' : 'cai'} ${t}% nos próximos 7 dias`;
  const peaks = s.peakDays.length ? `, com picos de venda ${join(s.peakDays)}` : '';
  const pay = includeCalendar && s.calendar.daysToFifth <= 7 ? `. O 5º dia útil (${dm(s.calendar.fifthBusinessDay)}) está chegando` : '';
  return base + peaks + pay + '.';
}

export function localAnswer(question: string, snap: Snapshot, settings: ChatSettings): RawReply {
  const { intent, productId } = detectIntent(question, snap);
  const deep = settings.tone === 'analitico';
  const enabled = new Set(snap.availableSources ?? CHAT_CONTEXT_SOURCE_KEYS);
  const has = (source: ChatContextSource) => enabled.has(source);
  const sourceNames = (...keys: ChatContextSource[]) => keys.filter(has).map((key) => CHAT_CONTEXT_SOURCE_LABELS[key]);
  const unavailable = (source: string): RawReply => ({
    text: `Para responder com segurança, selecione a fonte **${source}** em Dados em uso e envie a pergunta novamente.`,
    productIds: [], actions: [], sources: [],
  });
  const crit = snap.rows.filter((r) => r.status === 'critico').sort((a, b) => a.coverageDays - b.coverageDays);
  const att = snap.rows.filter((r) => r.status === 'atencao').sort((a, b) => a.coverageDays - b.coverageDays);
  const hasStockAndForecast = has('estoque') && has('previsao');
  const withCalendar = has('calendario');

  if (intent === 'produto') {
    if (!has('estoque') && !has('previsao')) return unavailable('Estoque atual ou Previsão de demanda');
    const r = snap.rows.find((x) => x.productId === productId)!;
    if (!r) return unavailable('Estoque atual ou Previsão de demanda');
    let text: string;
    let needs = false;
    if (hasStockAndForecast) {
      const cov = r.coverageDays >= 99 ? 'mais de 99 dias' : `${n1.format(r.coverageDays)} dias`;
      text = `**${short(r.name)}**: ${n0.format(r.currentStock)} ${r.unit} em estoque, o que cobre ${cov} de vendas (demanda prevista de ${n1.format(r.dailyDemand)} ${r.unit}/dia).`;
      needs = (r.status === 'critico' || r.status === 'atencao') && r.suggestedOrder > 0;
      text += needs ? ` Está em nível ${r.status === 'critico' ? '**crítico**' : 'de atenção'}: sugiro pedir ${n0.format(r.suggestedOrder)} ${r.unit} (prazo do fornecedor: ${r.leadTimeDays} dias).` : r.status === 'excesso' ? ' Há excesso de estoque: evite novas compras e considere girar o item.' : ' A situação está saudável, sem necessidade de compra agora.';
      if (deep) text += ` Cálculo: ${n1.format(r.dailyDemand)} × (${r.leadTimeDays} + ${snap.targetDays} dias) − ${n0.format(r.currentStock)} em estoque − ${n0.format(r.inTransit)} a caminho. Margem bruta: ${r.price > 0 ? n0.format(((r.price - r.cost) / r.price) * 100) : 0}%.`;
    } else if (has('estoque')) {
      text = `**${short(r.name)}**: ${n0.format(r.currentStock)} ${r.unit} em estoque, com mínimo cadastrado de ${n0.format(r.minStock)} ${r.unit}.`;
    } else {
      text = `**${short(r.name)}**: demanda prevista de ${n1.format(r.dailyDemand)} ${r.unit}/dia, com tendência de ${r.trendPct > 0 ? 'alta' : r.trendPct < 0 ? 'queda' : 'estabilidade'} (${r.trendPct > 0 ? '+' : ''}${n0.format(r.trendPct)}%).`;
    }
    return { text, productIds: [r.productId], actions: needs ? [{ productId: r.productId, quantity: r.suggestedOrder }] : [], sources: sourceNames('estoque', 'previsao') };
  }

  if (intent === 'comprar') {
    if (!hasStockAndForecast) return unavailable('Estoque atual e Previsão de demanda');
    const focus = [...crit, ...att].slice(0, 4);
    if (!focus.length) {
      const min = [...snap.rows].sort((a, b) => a.coverageDays - b.coverageDays)[0];
      return { text: `Nenhum produto está em risco de ruptura agora. A menor cobertura é de ${n1.format(min?.coverageDays ?? 0)} dias (${min ? short(min.name) : '—'}). ${trendSentence(snap, withCalendar)}`, productIds: min ? [min.productId] : [], actions: [], sources: sourceNames('estoque', 'previsao', 'calendario') };
    }
    const lead = snap.rows.reduce((a, r) => Math.max(a, r.leadTimeDays), 0);
    let text = `Para esta semana, você tem **${crit.length} ${plural(crit.length, 'produto', 'produtos')} em nível crítico de ruptura**${att.length ? ` e ${att.length} em atenção` : ''}. ${trendSentence(snap, withCalendar)} Recomendo emitir os pedidos hoje: a menor cobertura é de ${n1.format(focus[0].coverageDays)} dias e os prazos de entrega chegam a ${lead} dias.`;
    if (deep) text += ` Cada pedido = demanda prevista × (prazo + ${snap.targetDays} dias de cobertura do perfil ${snap.profile}) − estoque − já pedido. Precisão do modelo: ${n0.format(snap.accuracy)}% (teste nos últimos 14 dias).`;
    return { text, productIds: focus.map((r) => r.productId), actions: focus.filter((r) => r.suggestedOrder > 0).slice(0, 3).map((r) => ({ productId: r.productId, quantity: r.suggestedOrder })), sources: sourceNames('estoque', 'previsao', 'calendario') };
  }

  if (intent === 'estoque') {
    if (!has('estoque')) return unavailable('Estoque atual');
    if (!snap.rows.length) return { text: 'Ainda não há produtos cadastrados para consultar o estoque.', productIds: [], actions: [], sources: ['Estoque atual'] };
    if (!has('previsao')) {
      const low = snap.rows.filter((r) => r.currentStock <= r.minStock).sort((a, b) => a.currentStock - a.minStock - (b.currentStock - b.minStock)).slice(0, 4);
      if (!low.length) return { text: `Nenhum dos ${n0.format(snap.rows.length)} produtos está abaixo do mínimo cadastrado.`, productIds: [], actions: [], sources: sourceNames('estoque') };
      return { text: `Abaixo do mínimo cadastrado: ${join(low.map((r) => `${short(r.name)} (${n0.format(r.currentStock)} de ${n0.format(r.minStock)} ${r.unit})`))}.`, productIds: low.map((r) => r.productId), actions: [], sources: sourceNames('estoque') };
    }
    const atRisk = [...crit, ...att].sort((a, b) => a.coverageDays - b.coverageDays).slice(0, 4);
    if (!atRisk.length) {
      return {
        text: `Nenhum dos ${n0.format(snap.rows.length)} produtos monitorados está crítico ou em atenção.`,
        productIds: [], actions: [], sources: sourceNames('estoque', 'previsao'),
      };
    }
    const summary = `${crit.length} ${plural(crit.length, 'produto crítico', 'produtos críticos')} e ${att.length} ${plural(att.length, 'produto em atenção', 'produtos em atenção')}`;
    const products = join(atRisk.map((r) => `${short(r.name)} (${n1.format(r.coverageDays)} dias de cobertura)`));
    const text = `Encontrei ${summary}. Menores coberturas: ${products}.`;
    return { text, productIds: atRisk.map((r) => r.productId), actions: [], sources: sourceNames('estoque', 'previsao') };
  }

  if (intent === 'parados') {
    if (!has('vendas') || !has('estoque')) return unavailable('Vendas e Estoque atual');
    if (!snap.slow.length) return { text: 'Nenhum produto está parado há mais de 10 dias. O giro está saudável.', productIds: [], actions: [], sources: ['Vendas (120 dias)', 'Estoque atual'] };
    const oldest = snap.slow[0];
    let text = `Há **${snap.slow.length} ${plural(snap.slow.length, 'produto parado', 'produtos parados')}** (10 dias ou mais sem venda), com ${money(snap.tiedCapital)} de capital imobilizado. O mais antigo é ${short(oldest.name)}, parado há ${oldest.daysIdle} dias. Evite recomprar esses itens e considere promoção ou combo para girá-los.`;
    if (deep) text += ` Capital parado = estoque × custo. O desconto máximo sem prejuízo é a margem bruta de cada item (veja em Vendas → Baixo Giro).`;
    return { text, productIds: snap.slow.slice(0, 4).map((s) => s.productId), actions: [], sources: ['Vendas (120 dias)', 'Estoque atual'] };
  }

  if (intent === 'vendas') {
    if (!has('vendas')) return unavailable('Vendas');
    const t = snap.top.slice(0, 3);
    let text = `Nos últimos 30 dias você vendeu **${money(snap.sales30.revenue)}** (${snap.sales30.vsPrevPct >= 0 ? '+' : '−'}${Math.abs(snap.sales30.vsPrevPct).toFixed(1).replace('.', ',')}% vs. os 30 dias anteriores) e ${n0.format(snap.sales30.volume)} itens. ${t.length ? `Mais vendidos: ${join(t.map((x) => `${short(x.name)} (${money(x.revenue)})`))}.` : ''}`;
    if (deep && t.length) text += ` Participação no faturamento: ${join(t.map((x) => `${short(x.name)} ${n1.format(x.sharePct)}%`))}.`;
    return { text, productIds: t.map((x) => x.productId), actions: [], sources: sourceNames('vendas') };
  }

  if (intent === 'previsao') {
    if (!has('previsao')) return unavailable('Previsão de demanda');
    const rising = [...snap.rows].filter((r) => r.trendPct > 8).sort((a, b) => b.trendPct - a.trendPct).slice(0, 3);
    const list = rising.length ? rising : [...snap.rows].sort((a, b) => b.dailyDemand - a.dailyDemand).slice(0, 3);
    let text = `${trendSentence(snap, withCalendar)} ${rising.length ? `Itens acelerando: ${join(rising.map((r) => `${short(r.name)} (+${r.trendPct.toFixed(0)}%)`))}.` : `Maiores demandas previstas: ${join(list.map((r) => `${short(r.name)} (${n1.format(r.dailyDemand)} ${r.unit}/dia)`))}.`}`;
    if (deep) text += ` Modelo: Holt-Winters com sazonalidade semanal; precisão de ${n0.format(snap.accuracy)}% em teste nos últimos 14 dias. Feriados e efeito de início de mês ainda não entram no modelo.`;
    return { text, productIds: list.map((r) => r.productId), actions: [], sources: sourceNames('vendas', 'previsao', 'calendario') };
  }

  const leader = snap.top[0];
  const parts: string[] = [];
  if (hasStockAndForecast) parts.push(`**${crit.length} ${plural(crit.length, 'item crítico', 'itens críticos')}** e ${att.length} em atenção.`);
  else if (has('estoque')) parts.push(`${snap.rows.length} produtos monitorados no estoque.`);
  if (has('previsao')) parts.push(trendSentence(snap, withCalendar));
  if (has('vendas') && leader) parts.push(`Líder de vendas no mês: ${short(leader.name)}.`);
  if (has('vendas') && has('estoque')) parts.push(`Capital parado em mercadoria: ${money(snap.tiedCapital)}.`);
  if (withCalendar) parts.push(`Hoje é ${snap.calendar.weekday}, dia ${snap.calendar.dayOfMonth}.`);
  if (!parts.length) return unavailable('uma fonte de dados');
  let text = `${withCalendar ? `Resumo de hoje (${snap.calendar.weekday}): ` : 'Resumo: '}${parts.join(' ')} Pergunte sobre as fontes selecionadas para ver mais detalhes.`;
  if (deep && has('previsao')) text += ` Perfil de decisão: ${snap.profile} (${snap.targetDays} dias de cobertura-alvo).`;
  return { text, productIds: hasStockAndForecast ? crit.slice(0, 3).map((r) => r.productId) : [], actions: [], sources: sourceNames('vendas', 'estoque', 'previsao', 'calendario') };
}

