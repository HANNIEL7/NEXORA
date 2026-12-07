import { Bell, CircleAlert, Download, Lightbulb, RefreshCw, ShieldCheck, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { LineChart, type Pt } from '../components/LineChart';
import { Badge, ErrorBox, Segmented, Skeleton, useToast } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dayMonth, num, num1, signedPct } from '../lib/format';
import { STATUS_META, TREND_META, covText, type Row } from '../lib/types';
import { useApi } from '../lib/useApi';

interface Overview {
  horizon: number; filtered: boolean;
  kpis: { estimatedDemandPct: number; accuracy: number; overloadItems: number };
  chart: { history: Pt[]; forecast: Pt[]; peak: { date: string; value: number } };
  trigger: { text: string; source: string } | null;
}
interface Products { total: number; rows: Row[] }

const ACTION = { ajustar_pedido: 'Ajustar Pedido', antecipar_compra: 'Antecipar Compra', manter: 'Manter', criar_oferta: 'Manter' } as const;

export function Previsao() {
  const toast = useToast();
  const { user } = useAuth();
  const [horizon, setHorizon] = useState(15);
  const [category, setCategory] = useState('');
  const [productId, setProductId] = useState('');
  const [sort, setSort] = useState('cobertura');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const f = new URLSearchParams({ horizon: String(horizon), ...(category && { category }), ...(productId && { productId }) });
  const ov = useApi<Overview>(`/forecast/overview?${f}`);
  const table = useApi<Products>(`/forecast/products?${f}&sort=${sort}&limit=${all ? 50 : 5}`);
  const cats = useApi<string[]>('/inventory/categories');
  const picker = useApi<Products>('/forecast/products?limit=50&sort=nome');
  const refresh = () => { ov.reload(); table.reload(); };

  async function exportPdf() {
    if (!ov.data || !table.data || ov.loading || table.loading) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({
        horizon: String(horizon),
        sort,
        limit: String(Math.max(1, table.data.total)),
        ...(category && { category }),
        ...(productId && { productId }),
      });
      const products = await api<Products>(`/forecast/products?${params}`);
      const { buildForecastPdf } = await import('../lib/forecastPdf');
      const pdf = await buildForecastPdf({
        businessName: user?.business.name ?? 'Meu negócio',
        horizon,
        estimatedDemandPct: ov.data.kpis.estimatedDemandPct,
        accuracy: ov.data.kpis.accuracy,
        overloadItems: ov.data.kpis.overloadItems,
        history: ov.data.chart.history,
        forecast: ov.data.chart.forecast,
        rows: products.rows,
      });
      pdf.save(`relatorio-previsao-nexora-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setExporting(false);
    }
  }

  async function act(r: Row) {
    setBusy(r.productId);
    try { const o = await api<{ quantity: number }>(`/inventory/${r.productId}/replenish`, { method: 'POST', json: {} }); toast(`Pedido criado: ${num(o.quantity)} ${r.unit} de ${r.name.split(' (')[0]}`); refresh(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(null); }
  }

  const o = ov.data;
  const productsInCategory = (picker.data?.rows ?? []).filter((r) => !category || r.category === category);

  return (
    <>
      <header className="topbar"><div className="grow"><h1>Previsão de Demanda</h1><p>Projeções baseadas no histórico de vendas e na sazonalidade semanal.</p></div>
        <span className="chip"><i />IA Nexora ativa</span>
        <button className="btn" onClick={refresh}><RefreshCw size={14} /> Atualizar</button>
        <button className="btn" disabled={exporting || !ov.data || !table.data || ov.loading || table.loading} onClick={exportPdf}><Download size={14} /> {exporting ? 'Gerando PDF...' : 'Exportar PDF'}</button>
      </header>

      <div className="page">
        <div className="page-head">
          <div><p style={{ marginTop: 0 }}>Histórico consolidado recente versus estimativa, com faixa de incerteza para o próximo ciclo. Os filtros valem para o gráfico, os indicadores e a tabela.</p></div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <select className="input" style={{ width: 'auto' }} aria-label="Categoria" value={category} onChange={(e) => { setCategory(e.target.value); setProductId(''); }}><option value="">Todas as Categorias</option>{(cats.data ?? []).map((c) => <option key={c}>{c}</option>)}</select>
            <select className="input" style={{ width: 'auto' }} aria-label="Produto" value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">Todos os Produtos</option>{productsInCategory.map((r) => <option key={r.productId} value={r.productId}>{r.name}</option>)}</select>
            <Segmented label="Horizonte da previsão" options={[{ value: 7, label: '7 dias' }, { value: 15, label: '15 dias' }, { value: 30, label: '30 dias' }]} value={horizon} onChange={setHorizon} />
          </div>
        </div>

        {ov.error && <ErrorBox message={ov.error} onRetry={ov.reload} />}
        <section className="grid-4" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} aria-label="Indicadores de previsão">
          {!o ? [0, 1, 2].map((i) => <Skeleton key={i} h={110} />) : <>
            <div className="card kpi"><div className="kpi-top">DEMANDA ESTIMADA<span className="kpi-ico"><TrendingUp size={16} /></span></div><div className="kpi-value">{signedPct(o.kpis.estimatedDemandPct)}</div><div className="kpi-foot">Próximos {horizon} dias vs. os {horizon} dias anteriores</div></div>
            <div className="card kpi"><div className="kpi-top">PRECISÃO DO MODELO<span className="kpi-ico"><ShieldCheck size={16} /></span></div><div className="kpi-value">{num1(o.kpis.accuracy).replace('.', ',')}%</div><div className="kpi-foot">Medida em teste (backtest) sobre os últimos 14 dias</div></div>
            <div className="card kpi"><div className="kpi-top"><span className="tone-danger">RISCO DE RUPTURA</span><span className="kpi-ico" style={{ color: 'var(--danger)', background: 'var(--danger-soft)' }}><CircleAlert size={16} /></span></div><div className="kpi-value tone-danger">{o.kpis.overloadItems} <small>itens</small></div><div className="kpi-foot">Cobertura menor que 3,5 dias perante a demanda prevista</div></div>
          </>}
        </section>

        <section className="card">
          <div className="card-head"><div><h2>Projeção Comparativa de Demanda <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>(unidades por dia)</span></h2><p>Histórico real recente e projeção da IA com faixa de confiança de 80%.</p></div>
            {o && <Badge tone="accent">Pico previsto: {num(o.chart.peak.value)} un em {dayMonth(o.chart.peak.date)}</Badge>}</div>
          <div className="legend"><span><i />Histórico real</span><span><i className="f" />Projeção IA</span><span><i style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent)' }} />Faixa de confiança</span></div>
          {o ? <LineChart history={o.chart.history} forecast={o.chart.forecast} showBand label={`Gráfico de demanda diária: últimos 14 dias e previsão de ${horizon} dias com faixa de confiança`} /> : <Skeleton h={300} />}
          {o?.trigger && <div className="callout" style={{ marginTop: 14 }}><Lightbulb size={18} color="var(--warning)" /><span><b>Gatilho de Demanda:</b> {o.trigger.text}</span></div>}
        </section>

        <section className="card" style={{ padding: 0 }}>
          <div className="card-head" style={{ padding: '18px 20px 0' }}><div><h2>Previsão Detalhada por Produto</h2><p>Níveis de estoque atuais versus demanda diária prevista para o período.</p></div>
            <select className="input" style={{ width: 'auto' }} aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value)}><option value="cobertura">Menor cobertura (risco)</option><option value="demanda">Maior demanda</option><option value="nome">Nome (A–Z)</option></select></div>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Produto</th><th>Categoria</th><th className="num">Demanda prevista</th><th className="num">Estoque atual</th><th>Dias de cobertura</th><th>Tendência</th><th>Ação recomendada</th></tr></thead>
            <tbody>
              {table.loading && !table.data && <tr><td colSpan={7}><Skeleton h={180} /></td></tr>}
              {table.data?.rows.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 28 }}>Nenhum produto neste filtro.</td></tr>}
              {table.data?.rows.map((r) => (
                <tr key={r.productId}>
                  <td><div style={{ display: 'flex', alignItems: 'center' }}><i className={`dotc dot-${r.status}`} /><div className="prod"><div><b>{r.name}</b><small>{r.brand} • SKU {r.sku}</small></div></div></div></td>
                  <td className="muted">{r.category}</td>
                  <td className="num mono"><b>{num1(r.dailyDemand).replace('.', ',')} {r.unit}/dia</b><br /><small className={r.vsNormalPct >= 0 ? 'up' : 'down'}>({signedPct(r.vsNormalPct, 0)} vs normal)</small></td>
                  <td className="num mono">{num(r.currentStock)} {r.unit}</td>
                  <td><Badge tone={STATUS_META[r.status].tone}>{covText(r.coverageDays)}</Badge></td>
                  <td><span className={TREND_META[r.trend].cls}>{TREND_META[r.trend].label}</span></td>
                  <td>{r.action === 'manter' || r.action === 'criar_oferta' ? <button className="btn btn-sm" disabled>{ACTION[r.action]}</button> : <button className={`btn btn-sm ${r.action === 'ajustar_pedido' ? 'btn-primary' : ''}`} disabled={busy === r.productId} onClick={() => act(r)}>{ACTION[r.action]}</button>}</td>
                </tr>
              ))}
            </tbody></table></div>
          <div className="card-foot" style={{ margin: 0, padding: 14 }}>
            <span><Bell size={12} style={{ verticalAlign: -1 }} /> Exibindo {table.data?.rows.length ?? 0} de {table.data?.total ?? 0} produtos</span>
            {table.data && table.data.total > 5 && <button className="btn btn-sm btn-ghost" onClick={() => setAll(!all)}>{all ? 'Mostrar apenas os 5 principais' : `Ver catálogo completo (${table.data.total} itens) →`}</button>}
          </div>
        </section>
      </div>
    </>
  );
}
