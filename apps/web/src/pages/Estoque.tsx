import { Archive, CircleAlert, DollarSign, Download, Hourglass, Package, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, ErrorBox, Modal, Pagination, Skeleton, useToast } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { money, num, num1 } from '../lib/format';
import { STATUS_META, TREND_META, covText, type Row } from '../lib/types';
import { useApi } from '../lib/useApi';

interface Page { total: number; page: number; pages: number; pageSize: number; rows: Row[] }
interface Summary { totalSkus: number; totalUnits: number; critical: number; excess: number; immobilizedValue: number; avgCoverageDays: number }
interface Order { id: string; productName: string; unit: string; quantity: number; status: string; createdAt: string }

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function Estoque() {
  const toast = useToast();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [sort, setSort] = useState('cobertura');
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const [modal, setModal] = useState<null | { kind: 'produto' } | { kind: 'pedido' } | { kind: 'contagem'; row: Row } | { kind: 'detalhe'; row: Row }>(null);

  // a busca volta para a página 1 sempre que um filtro muda
  useEffect(() => setPage(1), [q, category, status, sort]);
  // "Novo Pedido" (sidebar) navega para /estoque?novo=1: abre o modal e limpa o parâmetro, mesmo se a tela já estiver aberta
  useEffect(() => {
    if (!params.get('novo')) return;
    setModal({ kind: 'pedido' });
    params.delete('novo');
    setParams(params, { replace: true });
  }, [params, setParams]);

  const qs = new URLSearchParams({ page: String(page), pageSize: '8', sort, ...(q && { search: q }), ...(category && { category }), ...(status && { status }) });
  const list = useApi<Page>(`/inventory?${qs}`);
  const summary = useApi<Summary>('/inventory/summary');
  const cats = useApi<string[]>('/inventory/categories');
  const orders = useApi<Order[]>('/inventory/orders');
  const refresh = () => { list.reload(); summary.reload(); orders.reload(); cats.reload(); };
  const [busy, setBusy] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  async function exportPdf() {
    if (!summary.data) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({
        page: '1',
        pageSize: '50',
        sort,
        ...(q && { search: q }),
        ...(category && { category }),
        ...(status && { status }),
      });
      const firstPage = await api<Page>(`/inventory?${params}`);
      const allRows = [...firstPage.rows];
      for (let nextPage = 2; nextPage <= firstPage.pages; nextPage++) {
        params.set('page', String(nextPage));
        const pageResult = await api<Page>(`/inventory?${params}`);
        allRows.push(...pageResult.rows);
      }
      const { buildInventoryPdf } = await import('../lib/inventoryPdf');
      const pdf = await buildInventoryPdf({
        businessName: user?.business.name ?? 'Minha Empresa',
        segment: user?.business.segment,
        summary: summary.data,
        rows: allRows,
        filters: {
          search: q,
          category,
          status: status ? STATUS_META[status as keyof typeof STATUS_META].label : '',
          sort: sort === 'nome' ? 'Nome (A-Z)' : sort === 'estoque' ? 'Maior estoque' : 'Menor cobertura',
        },
      });
      pdf.save(`estoque-${user?.business.name?.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'nexora'}-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setExporting(false);
    }
  }

  async function replenish(r: Row) {
    setBusy(r.productId);
    try { const o = await api<{ quantity: number }>(`/inventory/${r.productId}/replenish`, { method: 'POST', json: {} }); toast(`Pedido criado: ${num(o.quantity)} ${r.unit} de ${r.name.split(' (')[0]}`); refresh(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(null); }
  }
  async function receive(id: string) {
    try { await api(`/inventory/orders/${id}/receive`, { method: 'POST' }); toast('Pedido recebido e estoque atualizado'); refresh(); } catch (e) { toast((e as Error).message, 'error'); }
  }

  const s = summary.data;
  const pending = (orders.data ?? []).filter((o) => o.status === 'pendente');
  const hasFilter = !!(search || category || status);

  return (
    <>
      <header className="topbar"><div className="grow"><h1>Gerenciamento de Estoque</h1><p>Giro diário, cobertura estimada e previsão inteligente para reposição sem rupturas.</p></div>
        <span className="chip"><i />Estoque sincronizado</span>
        <button className="btn" onClick={refresh}><RefreshCw size={14} /> Atualizar</button>
        <button className="btn" disabled={exporting || !summary.data} onClick={exportPdf}><Download size={14} /> {exporting ? 'Gerando PDF...' : 'Exportar Inventário PDF'}</button>
        <button className="btn btn-primary" onClick={() => setModal({ kind: 'produto' })}><Plus size={14} /> Novo Produto</button>
      </header>

      <div className="page">
        <section className="grid-4" aria-label="Indicadores de estoque">
          {!s ? [0, 1, 2, 3].map((i) => <Skeleton key={i} h={110} />) : <>
            <div className="card kpi"><div className="kpi-top">TOTAL DE ITENS<span className="kpi-ico"><Archive size={16} /></span></div><div className="kpi-value">{num(s.totalSkus)} <small>SKUs</small></div><div className="kpi-foot">{num(s.totalUnits)} unidades em estoque</div></div>
            <div className="card kpi"><div className="kpi-top"><span className="tone-danger">ESTOQUE CRÍTICO</span><span className="kpi-ico" style={{ color: 'var(--danger)', background: 'var(--danger-soft)' }}><CircleAlert size={16} /></span></div><div className="kpi-value tone-danger">{s.critical} <small>itens</small></div><div className="kpi-foot tone-danger">Cobertura menor que 3,5 dias</div></div>
            <div className="card kpi"><div className="kpi-top"><span className="tone-violet">EXCESSO DE ESTOQUE</span><span className="kpi-ico" style={{ color: 'var(--violet)', background: 'var(--violet-soft)' }}><Hourglass size={16} /></span></div><div className="kpi-value tone-violet">{s.excess} <small>itens</small></div><div className="kpi-foot tone-violet">Cobertura acima de 30 dias</div></div>
            <div className="card kpi"><div className="kpi-top">VALOR IMOBILIZADO<span className="kpi-ico"><DollarSign size={16} /></span></div><div className="kpi-value">{money(s.immobilizedValue)}</div><div className="kpi-foot">Cobertura média de {num1(s.avgCoverageDays).replace('.', ',')} dias</div></div>
          </>}
        </section>

        {pending.length > 0 && (
          <section className="card" aria-label="Pedidos pendentes">
            <div className="card-head"><div><h2>Pedidos de reposição a caminho</h2><p>Marque como recebido quando a mercadoria chegar: o estoque é atualizado.</p></div><Badge tone="primary">{pending.length} pendentes</Badge></div>
            <div className="rows">{pending.map((o) => (
              <div className="row" key={o.id}><div><div className="row-title">{o.productName}</div><div className="row-sub">{num(o.quantity)} {o.unit} • criado em {new Date(o.createdAt).toLocaleDateString('pt-BR')}</div></div><button className="btn btn-sm" onClick={() => receive(o.id)}>Marcar recebido</button></div>
            ))}</div>
          </section>
        )}

        <section className="card" style={{ padding: 0 }}>
          <div className="filters">
            <div className="input-wrap"><Search size={16} /><input className="input" placeholder="Buscar por nome, marca ou código SKU…" aria-label="Buscar produtos" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <select className="input" aria-label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Categoria: Todas</option>{(cats.data ?? []).map((c) => <option key={c}>{c}</option>)}</select>
            <select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Status: Todos</option>{Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            <select className="input" aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value)}><option value="cobertura">Menor cobertura</option><option value="nome">Nome (A–Z)</option><option value="estoque">Maior estoque</option></select>
            {hasFilter && <button className="btn" onClick={() => { setSearch(''); setCategory(''); setStatus(''); }}><X size={14} /> Limpar</button>}
          </div>
          {list.error && <div style={{ padding: 14 }}><ErrorBox message={list.error} onRetry={list.reload} /></div>}
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Produto &amp; código</th><th>Categoria</th><th className="num">Estoque atual / mínimo</th><th className="num">Dias de cobertura</th><th>Giro estimado</th><th>Status</th><th>Ação rápida</th></tr></thead>
              <tbody>
                {list.loading && !list.data && <tr><td colSpan={7}><Skeleton h={200} /></td></tr>}
                {list.data?.rows.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 32 }}>Nenhum produto encontrado com esses filtros.</td></tr>}
                {list.data?.rows.map((r) => {
                  const st = STATUS_META[r.status];
                  return (
                    <tr key={r.productId}>
                      <td><div className="prod"><span className="prod-ico"><Package size={16} /></span><div><b>{r.name}</b><small>SKU: #{r.sku} • {r.brand}</small></div></div></td>
                      <td><Badge>{r.category}</Badge></td>
                      <td className="num mono"><b className={`cov-${r.status}`}>{num(r.currentStock)} {r.unit}</b> <span className="subtle">/ {num(r.minStock)} {r.unit}</span></td>
                      <td className={`num mono cov-${r.status}`}>{covText(r.coverageDays)}</td>
                      <td><span className={TREND_META[r.trend].cls}>{TREND_META[r.trend].label}</span></td>
                      <td><Badge tone={st.tone}>{st.label}</Badge></td>
                      <td><div style={{ display: 'flex', gap: 6 }}>
                        {r.status === 'critico' || r.status === 'atencao'
                          ? <button className={`btn btn-sm ${r.status === 'critico' ? 'btn-primary' : ''}`} disabled={busy === r.productId} onClick={() => replenish(r)}>{r.status === 'critico' ? 'Repor Pedido' : 'Programar'}</button>
                          : <button className="btn btn-sm" onClick={() => setModal({ kind: 'detalhe', row: r })}>Detalhes</button>}
                        <button className="btn btn-sm btn-ghost" onClick={() => setModal({ kind: 'contagem', row: r })} aria-label={`Contar estoque de ${r.name}`}>Contar</button>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {list.data && <div className="card-foot" style={{ margin: 0, padding: 14 }}><span>Mostrando {list.data.rows.length ? (list.data.page - 1) * list.data.pageSize + 1 : 0} a {(list.data.page - 1) * list.data.pageSize + list.data.rows.length} de <b style={{ color: 'var(--text)' }}>{num(list.data.total)}</b> produtos</span><Pagination page={list.data.page} pages={list.data.pages} onChange={setPage} /></div>}
        </section>
      </div>

      {modal?.kind === 'produto' && <ProductModal categories={cats.data ?? []} onClose={() => setModal(null)} onDone={() => { setModal(null); refresh(); }} />}
      {modal?.kind === 'pedido' && <OrderModal onClose={() => setModal(null)} onDone={() => { setModal(null); refresh(); }} />}
      {modal?.kind === 'contagem' && <CountModal row={modal.row} onClose={() => setModal(null)} onDone={() => { setModal(null); refresh(); }} />}
      {modal?.kind === 'detalhe' && <DetailModal row={modal.row} onClose={() => setModal(null)} />}
    </>
  );
}

function DetailModal({ row: r, onClose }: { row: Row; onClose: () => void }) {
  const dem = r.dailyDemand;
  return (
    <Modal open onClose={onClose} title={r.name}>
      <dl className="kv">
        <dt>Demanda prevista</dt><dd>{num1(dem).replace('.', ',')} {r.unit}/dia ({r.vsNormalPct >= 0 ? '+' : ''}{r.vsNormalPct.toFixed(0)}% vs normal)</dd>
        <dt>Cobertura</dt><dd>{covText(r.coverageDays)}</dd>
        <dt>Prazo do fornecedor</dt><dd>{r.leadTimeDays} dias</dd>
        <dt>Já pedido (a caminho)</dt><dd>{num(r.inTransit)} {r.unit}</dd>
        <dt>Pedido sugerido</dt><dd>{num(r.suggestedOrder)} {r.unit}</dd>
        <dt>Margem bruta</dt><dd>{r.price > 0 ? (((r.price - r.cost) / r.price) * 100).toFixed(0) : 0}%</dd>
        <dt>Acerto do modelo (backtest)</dt><dd>{r.accuracy.toFixed(0)}%</dd>
      </dl>
      {r.status === 'excesso' && <p className="callout">Estoque cobre {covText(r.coverageDays)} de vendas: evite novas compras e considere uma promoção para liberar capital.</p>}
      <div className="modal-actions"><button className="btn" onClick={onClose}>Fechar</button></div>
    </Modal>
  );
}

function CountModal({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState(String(row.currentStock));
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await api(`/inventory/${row.productId}/count`, { method: 'PATCH', json: { currentStock: Number(v) } }); toast('Contagem registrada'); onDone(); }
    catch (err) { toast((err as Error).message, 'error'); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title="Contagem de inventário" width={440}>
      <form onSubmit={submit} className="modal-body" style={{ padding: 0 }}>
        <p className="muted">{row.name}<br />Sistema indica <b>{num(row.currentStock)} {row.unit}</b>. Informe a quantidade contada na prateleira:</p>
        <div className="field"><label htmlFor="cnt">Quantidade real ({row.unit})</label><input id="cnt" className="input" type="number" min={0} step={1} value={v} onChange={(e) => setV(e.target.value)} autoFocus required /></div>
        <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy || v === '' || Number(v) < 0 || !Number.isInteger(Number(v))}>Salvar contagem</button></div>
      </form>
    </Modal>
  );
}

function OrderModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const all = useApi<Page>('/inventory?pageSize=50&sort=nome');
  const [pid, setPid] = useState('');
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);
  const row = all.data?.rows.find((r) => r.productId === pid);
  useEffect(() => { if (row) setQty(String(row.suggestedOrder || '')); }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await api(`/inventory/${pid}/replenish`, { method: 'POST', json: { quantity: Number(qty) } }); toast('Pedido de reposição criado'); onDone(); }
    catch (err) { toast(err instanceof ApiError ? err.message : 'Erro ao criar pedido', 'error'); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title="Novo pedido de reposição" width={460}>
      <form onSubmit={submit} className="modal-body" style={{ padding: 0 }}>
        <div className="field"><label htmlFor="pp">Produto</label><select id="pp" className="input" value={pid} onChange={(e) => setPid(e.target.value)} required><option value="">Selecione…</option>{all.data?.rows.map((r) => <option key={r.productId} value={r.productId}>{r.name}</option>)}</select></div>
        <div className="field"><label htmlFor="pq">Quantidade {row ? `(${row.unit})` : ''}</label><input id="pq" className="input" type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
          {row && <span className="hint">Sugestão da previsão: {num(row.suggestedOrder)} {row.unit} • cobertura atual {covText(row.coverageDays)}</span>}</div>
        <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy || !pid || Number(qty) < 1}>Criar pedido</button></div>
      </form>
    </Modal>
  );
}

function ProductModal({ categories, onClose, onDone }: { categories: string[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ sku: '', name: '', brand: '', category: '', unit: 'un', currentStock: '0', minStock: '10', price: '', cost: '', leadTimeDays: '3' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      await api('/inventory', { method: 'POST', json: { sku: f.sku.trim(), name: f.name.trim(), brand: f.brand.trim(), category: f.category.trim(), unit: f.unit, currentStock: Number(f.currentStock), minStock: Number(f.minStock), price: Number(f.price), ...(f.cost && { cost: Number(f.cost) }), leadTimeDays: Number(f.leadTimeDays) } });
      toast('Produto cadastrado. A previsão passa a considerá-lo quando houver vendas.'); onDone();
    } catch (err) { toast((err as Error).message, 'error'); setBusy(false); }
  }
  const ok = f.sku && f.name && f.brand && f.category && Number(f.price) > 0;
  return (
    <Modal open onClose={onClose} title="Novo produto" width={620}>
      <form onSubmit={submit} className="modal-body" style={{ padding: 0 }}>
        <div className="form-grid">
          <div className="field"><label htmlFor="f-sku">SKU *</label><input id="f-sku" className="input" value={f.sku} onChange={set('sku')} required /></div>
          <div className="field"><label htmlFor="f-name">Nome *</label><input id="f-name" className="input" value={f.name} onChange={set('name')} required /></div>
          <div className="field"><label htmlFor="f-brand">Marca *</label><input id="f-brand" className="input" value={f.brand} onChange={set('brand')} required /></div>
          <div className="field"><label htmlFor="f-cat">Categoria *</label><input id="f-cat" className="input" list="cats" value={f.category} onChange={set('category')} required /><datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></div>
          <div className="field"><label htmlFor="f-unit">Unidade</label><select id="f-unit" className="input" value={f.unit} onChange={set('unit')}>{['un', 'pct', 'cx', 'gf', 'kg'].map((u) => <option key={u}>{u}</option>)}</select></div>
          <div className="field"><label htmlFor="f-lead">Prazo do fornecedor (dias)</label><input id="f-lead" className="input" type="number" min={1} value={f.leadTimeDays} onChange={set('leadTimeDays')} /></div>
          <div className="field"><label htmlFor="f-stock">Estoque atual</label><input id="f-stock" className="input" type="number" min={0} value={f.currentStock} onChange={set('currentStock')} /></div>
          <div className="field"><label htmlFor="f-min">Estoque mínimo</label><input id="f-min" className="input" type="number" min={0} value={f.minStock} onChange={set('minStock')} /></div>
          <div className="field"><label htmlFor="f-price">Preço de venda (R$) *</label><input id="f-price" className="input" type="number" min={0} step="0.01" value={f.price} onChange={set('price')} required /></div>
          <div className="field"><label htmlFor="f-cost">Custo (R$)</label><input id="f-cost" className="input" type="number" min={0} step="0.01" value={f.cost} onChange={set('cost')} /><span className="hint">Em branco: assume 70% do preço.</span></div>
        </div>
        <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy || !ok}>Cadastrar produto</button></div>
      </form>
    </Modal>
  );
}
