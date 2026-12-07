import { DollarSign, Download, Package, ShoppingCart, Star, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, type Pt } from '../components/LineChart';
import { Badge, ErrorBox, Modal, Segmented, Skeleton, useToast } from '../components/ui';
import { downloadCsv } from '../lib/api';
import { money, num, num1, shortDate, signedPct } from '../lib/format';
import { useApi } from '../lib/useApi';

interface Summary { revenue: number; revenueVsPrevPct: number; avgTicket: number; avgTicketVsPrevPct: number; volume: number; volumePerDay: number; leader: { name: string; units: number } | null }
interface Day { date: string; current: number; previous: number }
interface Top { rank: number; name: string; quantity: number; revenue: number; sharePct: number }
interface Slow { items: { productId: string; name: string; stock: number; unit: string; daysIdle: number; tiedCapital: number; marginPct: number; price: number; cost: number; action: 'promover' | 'combo' }[]; tiedCapital: number }
interface Insight { title: string; detail: string }

const PERIODS = [{ value: 1, label: 'Hoje' }, { value: 7, label: '7 dias' }, { value: 30, label: '30 dias' }, { value: 365, label: '1 ano' }];

export function Vendas() {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<'revenue' | 'quantity'>('revenue');
  const [promo, setPromo] = useState<Slow['items'][number] | null>(null);
  const sum = useApi<Summary>(`/sales/summary?days=${days}`);
  const daily = useApi<Day[]>(`/sales/daily?days=${days}&metric=${metric}`);
  const top = useApi<Top[]>(`/sales/top?days=${days}`);
  const slow = useApi<Slow>('/sales/slow');
  const ins = useApi<Insight>(`/sales/insight?days=${days}`);

  const s = sum.data;
  const cur: Pt[] = (daily.data ?? []).map((d) => ({ date: d.date, value: d.current }));
  const prev: Pt[] = (daily.data ?? []).map((d) => ({ date: d.date, value: d.previous }));
  const periodLabel = days === 1 ? 'ontem' : `${days === 365 ? '1 ano' : days + ' dias'} anteriores`;

  return (
    <>
      <header className="topbar"><div className="grow"><h1>Vendas &amp; Desempenho</h1><p>Faturamento, fluxo diário e itens de maior impacto no faturamento.</p></div>
        <Segmented label="Período" options={PERIODS} value={days} onChange={setDays} />
        <button className="btn" onClick={() => downloadCsv(`/sales/export.csv?days=${days}`, 'vendas-nexora.csv').catch((e) => toast(e.message, 'error'))}><Download size={14} /> Exportar Relatório</button>
      </header>

      <div className="page">
        {(sum.error || daily.error) && <ErrorBox message={(sum.error ?? daily.error)!} onRetry={() => { sum.reload(); daily.reload(); }} />}
        <section className="grid-4" aria-label="Indicadores de vendas">
          {!s ? [0, 1, 2, 3].map((i) => <Skeleton key={i} h={110} />) : <>
            <div className="card kpi"><div className="kpi-top">TOTAL VENDIDO<span className="kpi-ico"><DollarSign size={16} /></span></div><div className="kpi-value">{money(s.revenue)}</div><div className="kpi-foot"><span className={s.revenueVsPrevPct >= 0 ? 'up' : 'down'}>{s.revenueVsPrevPct >= 0 ? '↑' : '↓'} {signedPct(s.revenueVsPrevPct)}</span> vs. {periodLabel}</div></div>
            <div className="card kpi"><div className="kpi-top">TICKET MÉDIO POR CLIENTE<span className="kpi-ico"><ShoppingCart size={16} /></span></div><div className="kpi-value">{money(s.avgTicket)}</div><div className="kpi-foot"><span className={s.avgTicketVsPrevPct >= 0 ? 'up' : 'down'}>{s.avgTicketVsPrevPct >= 0 ? '↑' : '↓'} {signedPct(s.avgTicketVsPrevPct)}</span> por cesta de compras</div></div>
            <div className="card kpi"><div className="kpi-top">VOLUME TOTAL DE VENDAS<span className="kpi-ico"><Package size={16} /></span></div><div className="kpi-value">{num(s.volume)} <small>itens</small></div><div className="kpi-foot">Média de {num(s.volumePerDay)} itens/dia</div></div>
            <div className="card kpi"><div className="kpi-top">PRODUTO LÍDER<span className="kpi-ico"><Star size={16} /></span></div><div className="kpi-value" style={{ fontSize: 20 }}>{s.leader?.name.split(' (')[0] ?? '—'}</div><div className="kpi-foot">{s.leader ? `${num(s.leader.units)} un faturadas` : 'Sem vendas no período'}</div></div>
          </>}
        </section>

        <section className="card">
          <div className="card-head"><div><h2>Faturamento Diário e Comparação com Período Anterior</h2><p>Vendas diárias do período versus o período imediatamente anterior.</p></div>
            <Segmented label="Métrica" options={[{ value: 'revenue' as const, label: 'Por Faturamento (R$)' }, { value: 'quantity' as const, label: 'Por Quantidade (un)' }]} value={metric} onChange={setMetric} /></div>
          <div className="legend"><span><i />Período atual</span><span><i className="f" style={{ borderColor: 'var(--text-subtle)' }} />Período anterior</span></div>
          {daily.data ? <LineChart history={cur} forecast={[]} compare={prev} fmtY={(v) => (metric === 'revenue' ? `R$ ${num(v)}` : num(v))} label="Gráfico de vendas diárias do período atual comparado ao período anterior" /> : <Skeleton h={300} />}
          <div className="card-foot"><span>{cur.length ? `${shortDate(cur[0].date)} a ${shortDate(cur[cur.length - 1].date)}` : ''}</span><span>{days === 1 ? 'Gráfico mostra os últimos 7 dias' : ''}</span></div>
        </section>

        <section className="grid-2">
          <div className="card">
            <div className="card-head"><div><h2>Produtos Mais Vendidos</h2><p>Top 5 por faturamento acumulado no período</p></div><Badge tone="success">Alta demanda</Badge></div>
            <div className="rows">
              {!top.data && <Skeleton h={160} />}
              {top.data?.length === 0 && <p className="muted">Sem vendas no período.</p>}
              {top.data?.map((t) => (
                <div className="row" key={t.rank}><div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><span className="subtle mono">{String(t.rank).padStart(2, '0')}</span><div><div className="row-title">{t.name}</div><div className="row-sub">{num(t.quantity)} un vendidas</div></div></div>
                  <div style={{ textAlign: 'right' }}><b className="mono">{money(t.revenue)}</b><div className="row-sub">{num1(t.sharePct).replace('.', ',')}% do total</div></div></div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card-head"><div><h2>Produtos com Baixo Giro</h2><p>Estoque parado com sugestão de giro rápido</p></div></div>
            <div className="rows">
              {!slow.data && <Skeleton h={160} />}
              {slow.data?.items.length === 0 && <p className="muted">Nenhum produto parado. Bom sinal!</p>}
              {slow.data?.items.map((p) => (
                <div className="row" key={p.productId}><div><div className="row-title">{p.name} <span className="subtle" style={{ fontWeight: 400 }}>{num(p.stock)} {p.unit}</span></div><div className={`row-sub ${p.daysIdle >= 18 ? 'tone-danger' : 'tone-warning'}`}>{p.daysIdle} dias sem movimentação</div></div>
                  <button className="btn btn-sm" onClick={() => setPromo(p)}>{p.action === 'promover' ? 'Promover' : 'Combo'}</button></div>
              ))}
            </div>
            {slow.data && <div className="card-foot"><span>Capital parado em mercadoria</span><b style={{ color: 'var(--text)' }}>{money(slow.data.tiedCapital)}</b></div>}
          </div>
        </section>

        {ins.data && (
          <section className="card insight">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', flex: 1, minWidth: 260 }}><span className="kpi-ico"><Sparkles size={18} /></span><div><div className="ai-eyebrow" style={{ color: 'var(--accent)' }}>Insight Nexora • Análise de fluxo</div><div className="row-title" style={{ fontSize: 16 }}>{ins.data.title}</div><p className="muted" style={{ fontSize: 12, marginTop: 4 }}>{ins.data.detail}</p></div></div>
            <Link to="/previsao" className="btn" style={{ textDecoration: 'none' }}>Ver detalhes</Link>
          </section>
        )}
      </div>

      {promo && (
        <Modal open onClose={() => setPromo(null)} title={`${promo.action === 'promover' ? 'Sugestão de promoção' : 'Sugestão de combo'}: ${promo.name.split(' (')[0]}`}>
          <dl className="kv"><dt>Parado há</dt><dd>{promo.daysIdle} dias</dd><dt>Estoque</dt><dd>{num(promo.stock)} {promo.unit}</dd><dt>Capital parado</dt><dd>{money(promo.tiedCapital)}</dd><dt>Margem bruta atual</dt><dd>{num1(promo.marginPct).replace('.', ',')}%</dd><dt>Desconto máximo sem prejuízo</dt><dd>{num1(promo.marginPct).replace('.', ',')}%</dd><dt>Desconto sugerido</dt><dd>até {num1(promo.marginPct / 2).replace('.', ',')}%</dd></dl>
          <p className="callout">{promo.action === 'promover' ? 'Use metade da margem como desconto para girar o estoque sem comprometer o lucro e destaque o item perto do caixa.' : 'Associe este item a um produto de alto giro em um combo, para que a venda de um puxe a do outro.'} <br /><span className="subtle">Sugestão calculada a partir de preço e custo cadastrados; a promoção em si ainda é aplicada manualmente no PDV.</span></p>
          <div className="modal-actions"><button className="btn" onClick={() => setPromo(null)}>Fechar</button></div>
        </Modal>
      )}
    </>
  );
}
