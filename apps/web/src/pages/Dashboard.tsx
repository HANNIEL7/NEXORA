import { Bell, Download, RefreshCw, ShoppingBag, Archive, TrendingUp, Sparkles, ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LineChart, type Pt } from '../components/LineChart';
import { Badge, ErrorBox, Segmented, Skeleton, useToast, type Tone } from '../components/ui';
import { useAuth } from '../lib/auth';
import { api, downloadCsv } from '../lib/api';
import { greeting, money, num, num1, signedPct } from '../lib/format';
import { useApi } from '../lib/useApi';

interface StockRow { productId: string; name: string; unit: string; currentStock: number; inTransit: number; coverageDays: number; status: 'critico' | 'atencao' | 'saudavel' | 'excesso'; shortage: number; suggestedOrder: number; dailyDemand: number }
interface AlertItem { key: string; type: string; title: string; message: string; productId?: string; action: 'repor' | 'ver_lista' | 'promocao' }
interface Dash {
  kpis: { revenue: number; revenueVsPrevPct: number; totalUnits: number; criticalItems: number; demandForecastPct: number; alerts: number; urgentAlerts: number };
  chart: { history: Pt[]; forecast: Pt[]; accuracy: number };
  insight: { headline: string; body: string; confidence: number; transactions: number; source: 'ia-generativa' | 'motor-estatistico' };
  stock: StockRow[]; attention: AlertItem[];
}

const STATUS: Record<StockRow['status'], { label: string; tone: Tone }> = { critico: { label: 'Crítico', tone: 'danger' }, atencao: { label: 'Atenção', tone: 'warning' }, saudavel: { label: 'Saudável', tone: 'success' }, excesso: { label: 'Excesso', tone: 'violet' } };
const PERIODS = [{ value: 1, label: 'Hoje' }, { value: 7, label: '7 dias' }, { value: 30, label: '30 dias' }, { value: 90, label: '3 meses' }, { value: -1, label: 'Personalizado', disabled: true, title: 'Em breve' }];

export function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [chartRange, setChartRange] = useState(30);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const { data, error, loading, reload } = useApi<Dash>(`/dashboard?days=${days}&chart=${chartRange}`);

  useEffect(() => { if (data) setUpdatedAt(new Date()); }, [data]);

  const refresh = () => reload();
  const minutesAgo = Math.max(0, Math.round((Date.now() - updatedAt.getTime()) / 60000));

  /** Cria o pedido de reposição com a quantidade que o motor de previsão sugere. */
  async function replenish(productId: string, name: string) {
    setBusyKey(productId);
    try {
      const o = await api<{ quantity: number }>(`/inventory/${productId}/replenish`, { method: 'POST', json: {} });
      toast(`Pedido criado: ${num(o.quantity)} un de ${name.split(' (')[0]}`);
      refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusyKey(null); }
  }

  const k = data?.kpis;
  const act = (a: AlertItem) => a.action === 'repor' && a.productId ? replenish(a.productId, a.title) : nav(a.action === 'promocao' ? '/vendas' : '/previsao');

  return (
    <>
      <header className="topbar">
        <div className="grow"><h1>{greeting()}, {user?.name.split(' ')[0]}!</h1><p>Veja como está o seu negócio e o que merece sua atenção hoje.</p></div>
        <span className="chip"><i />Atualizado há {minutesAgo} min</span>
        <Segmented label="Período" options={PERIODS} value={days} onChange={setDays} />
        <button className="btn" onClick={refresh}><RefreshCw size={14} /> Atualizar dados</button>
        <button className="btn" onClick={() => downloadCsv(`/sales/export.csv?days=${days === 1 ? 7 : days}`, 'vendas-nexora.csv').catch((e) => toast(e.message, 'error'))}><Download size={14} /> Exportar</button>
      </header>

      <div className="page">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <><div className="grid-4"><Skeleton h={120} /><Skeleton h={120} /><Skeleton h={120} /><Skeleton h={120} /></div><Skeleton h={340} /></>}
        {data && k && <>
          <section className="grid-4" aria-label="Indicadores">
            <div className="card kpi"><div className="kpi-top">Vendas Registradas<span className="kpi-ico"><ShoppingBag size={16} /></span></div><div className="kpi-value">{money(k.revenue)}</div><div className="kpi-foot"><span className={k.revenueVsPrevPct >= 0 ? 'up' : 'down'}>{k.revenueVsPrevPct >= 0 ? '↑' : '↓'} {signedPct(k.revenueVsPrevPct)}</span> vs período anterior</div></div>
            <div className="card kpi"><div className="kpi-top">Estoque Total<span className="kpi-ico"><Archive size={16} /></span></div><div className="kpi-value">{num(k.totalUnits)} <small>itens</small></div><div className="kpi-foot"><b className="tone-danger">{k.criticalItems} itens críticos</b> • risco de falta</div></div>
            <div className="card kpi"><div className="kpi-top">Demanda Prevista<span className="kpi-ico"><TrendingUp size={16} /></span></div><div className="kpi-value">{signedPct(k.demandForecastPct, 0)}</div><div className="kpi-foot"><b className="tone-violet">{k.demandForecastPct >= 5 ? 'Projeção Alta' : k.demandForecastPct <= -5 ? 'Projeção em Queda' : 'Projeção Estável'}</b> • próx. 7 dias</div></div>
            <div className="card kpi"><div className="kpi-top">Alertas Ativos<span className="kpi-ico"><Bell size={16} /></span></div><div className="kpi-value">{k.alerts} <small>alertas</small></div><div className="kpi-foot"><b className="tone-warning">{k.urgentAlerts} urgentes</b> • atenção requerida</div></div>
          </section>

          <section className="grid-main">
            <div className="card dashboard-chart-card">
              <div className="card-head dashboard-chart-head"><div><h2>Evolução e Previsão de Vendas</h2><p>Unidades vendidas por dia com projeção preditiva Nexora</p></div>
                <Segmented label="Intervalo do gráfico" options={[{ value: 7, label: '7 dias' }, { value: 30, label: '30 dias' }, { value: 90, label: '90 dias' }]} value={chartRange} onChange={setChartRange} /></div>
              <div className="legend"><span><i />Vendas realizadas</span><span><i className="f" />Previsão (próx. 7 dias)</span></div>
              <LineChart history={data.chart.history} forecast={data.chart.forecast} label="Gráfico de unidades vendidas por dia e previsão dos próximos 7 dias" />
              <div className="card-foot"><span>✓ Assertividade histórica do modelo: <b style={{ color: 'var(--text)' }}>{num1(data.chart.accuracy).replace('.', ',')}%</b></span><span>Atualizado diariamente</span></div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="card-head"><h2 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Sparkles size={16} color="var(--primary-text)" /> Previsão Inteligente</h2><Badge tone="primary">{data.insight.source === 'ia-generativa' ? 'IA Generativa' : 'IA Ativa'}</Badge></div>
              <div className="ai-eyebrow">Tendência principal</div>
              <div className="ai-headline">{data.insight.headline}</div>
              <p className="muted" style={{ fontSize: 13 }}>{data.insight.body}</p>
              <div style={{ marginTop: 'auto', paddingTop: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span className="muted">Confiabilidade do Modelo</span><b>{data.insight.confidence}%</b></div>
                <div className="meter" role="progressbar" aria-valuenow={data.insight.confidence} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${data.insight.confidence}%` }} /></div>
                <div className="subtle" style={{ fontSize: 11, marginBottom: 14 }}>Base: {num(data.insight.transactions)} unidades vendidas analisadas</div>
                <Link to="/previsao" className="btn btn-primary btn-block" style={{ textDecoration: 'none' }}>Ver análise detalhada <ArrowRight size={14} /></Link>
              </div>
            </div>
          </section>

          <section className="grid-2">
            <div className="card">
              <div className="card-head"><div><h2>Situação do Estoque</h2><p>Itens prioritários para monitoramento de reposição</p></div><Link to="/estoque">Ver todos →</Link></div>
              <div className="rows">
                {data.stock.length === 0 && <p className="muted">Nenhum item precisa de reposição no momento.</p>}
                {data.stock.map((r) => {
                  const st = STATUS[r.status];
                  return (
                    <div className="row" key={r.productId}>
                      <div><div className="row-title">{r.name}<Badge tone={st.tone}>{st.label}</Badge></div>
                        <div className="row-sub">Atual: {num(r.currentStock)} {r.unit}{r.inTransit > 0 && <> • A caminho: {num(r.inTransit)} {r.unit}</>}{r.shortage < 0 && <> • <span className="tone-danger">Falta estimada: {num(r.shortage)} {r.unit}</span></>} • Cobertura{r.inTransit > 0 ? ' (inclui pedidos a caminho)' : ''}: {r.coverageDays >= 99 ? '99+' : num1(r.coverageDays).replace('.', ',')} dias</div></div>
                      <button className={`btn btn-sm ${r.status === 'critico' ? 'btn-primary' : ''}`} disabled={busyKey === r.productId} onClick={() => replenish(r.productId, r.name)}>{busyKey === r.productId ? '…' : r.status === 'critico' ? 'Repor' : 'Programar'}</button>
                    </div>
                  );
                })}
              </div>
              <div className="card-foot"><span>Última contagem: ontem, 19:30</span><Link to="/estoque">Fazer inventário</Link></div>
            </div>

            <div className="card">
              <div className="card-head"><div><h2>O Que Merece Atenção</h2><p>Alertas acionáveis e recomendações de reposição</p></div><Badge>{data.attention.length} avisos</Badge></div>
              <div className="rows">
                {data.attention.length === 0 && <p className="muted">Nenhum alerta no momento. Tudo sob controle.</p>}
                {data.attention.map((a) => (
                  <div className="row" key={a.key}>
                    <div><div className="row-title"><span className={a.type === 'ruptura' ? 'tone-danger' : a.type === 'oportunidade' ? 'tone-violet' : 'tone-warning'}>●</span> {a.title}</div><div className="row-sub">{a.message}</div></div>
                    <button className={`btn btn-sm ${a.action === 'repor' ? 'btn-danger' : ''}`} disabled={busyKey === a.productId} onClick={() => act(a)}>{a.action === 'repor' ? 'Repor' : a.action === 'ver_lista' ? 'Ver lista' : 'Promoção'}</button>
                  </div>
                ))}
              </div>
              <div className="card-foot"><span>Pedidos de reposição criados ficam em Estoque</span><Link to="/estoque">Ver pedidos</Link></div>
            </div>
          </section>
        </>}
      </div>
    </>
  );
}
