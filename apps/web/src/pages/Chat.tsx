import { Check, ChevronLeft, ChevronRight, ListChecks, MessageSquarePlus, MoreVertical, Pin, Search, SendHorizontal, SlidersHorizontal, Sparkles, Target, Trash2 } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AiSettingsModal } from '../components/AiSettingsModal';
import { Badge, ErrorBox, useToast } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { money, num, num1 } from '../lib/format';
import { STATUS_META, covText, type AiSettings, type ChatAct, type ChatCard, type ChatContextSource, type ChatMsg, type ConvItem } from '../lib/types';
import { useApi } from '../lib/useApi';

interface Context { engine: 'ia-generativa' | 'motor-local'; copilotEnabled: boolean; sources: { key: ChatContextSource; label: string; detail: string; status: string }[] }
interface Focus { productId: string; name: string; sku: string; unit: string; status: keyof typeof STATUS_META; currentStock: number; avgDailySales: number; coverageDays: number; price: number; leadTimeDays: number; suggestedOrder: number }

const SUGGESTIONS = ['O que devo comprar esta semana?', 'Quais produtos estão com estoque baixo?', 'Quais produtos estão parados?', 'Como foram as vendas dos últimos 30 dias?', 'Qual a previsão de demanda para os próximos dias?'];
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Renderiza **negrito** sem usar innerHTML (o texto vem do servidor/IA, nunca é tratado como HTML). */
function Rich({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith('**') && p.endsWith('**') ? <strong key={i} className={/cr[ií]tic|ruptura/i.test(p) ? 'tone-danger' : ''}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>)}</>;
}

function group(items: ConvItem[]) {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(new Date());
  const buckets: [string, ConvItem[]][] = [['Fixadas', []], ['Hoje', []], ['Ontem', []], ['Esta semana', []], ['Anteriores', []]];
  for (const c of items) {
    const age = Math.round((today - startOfDay(new Date(c.updatedAt))) / 86_400_000);
    buckets[c.pinned ? 0 : age <= 0 ? 1 : age === 1 ? 2 : age <= 7 ? 3 : 4][1].push(c);
  }
  return buckets.filter(([, xs]) => xs.length);
}

export function Chat() {
  const { user } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const convs = useApi<ConvItem[]>(`/chat/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const ctx = useApi<Context>('/chat/context');
  const settings = useApi<AiSettings>('/ai/settings');
  const [active, setActive] = useState<string | null>(null);
  const [title, setTitle] = useState('Nova conversa');
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ msg: string; retry: string } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusOverridden, setFocusOverridden] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeSources, setActiveSources] = useState<Set<ChatContextSource>>(new Set(['vendas', 'estoque', 'calendario', 'previsao']));
  const [historyVisible, setHistoryVisible] = useState(true);
  const [contextVisible, setContextVisible] = useState(true);
  const [menu, setMenu] = useState<string | null>(null);
  const [showCfg, setShowCfg] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const opened = useRef(false);

  const load = useCallback(async (id: string) => {
    try { const c = await api<{ id: string; title: string; messages: ChatMsg[] }>(`/chat/conversations/${id}`); setActive(c.id); setTitle(c.title); setMsgs(c.messages); setError(null); setFocusId(null); setFocusOverridden(false); setSelected(new Set()); }
    catch (e) { toast((e as Error).message, 'error'); }
  }, [toast]);

  // abre a conversa mais recente na primeira carga
  useEffect(() => { if (!opened.current && convs.data) { opened.current = true; if (convs.data[0]) void load(convs.data[0].id); } }, [convs.data, load]);
  useEffect(() => { const el = logRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]); // rola só a lista, nunca a página

  const lastCards = useMemo(() => [...msgs].reverse().find((m) => m.role === 'assistant' && m.cards.length)?.cards ?? [], [msgs]);
  const focusOptions = useMemo(() => {
    const products = new Map<string, ChatCard>();
    for (const card of msgs.flatMap((message) => message.cards)) products.set(card.productId, card);
    return [...products.values()];
  }, [msgs]);
  const focusProductId = focusOverridden ? focusId : lastCards[0]?.productId ?? null;
  const focus = useApi<Focus>(focusProductId ? `/chat/product/${focusProductId}` : null);
  const actions: ChatAct[] = useMemo(() => msgs.flatMap((m) => m.actions), [msgs]);
  const pending = actions.filter((a) => a.status === 'pendente');
  const enabled = settings.data?.copilotEnabled !== false;

  async function send(raw: string) {
    const content = raw.trim();
    if (!content || busy || !enabled || activeSources.size === 0) return;
    setBusy(true); setError(null); setText('');
    const temp: ChatMsg = { id: `tmp-${Date.now()}`, role: 'user', content, createdAt: new Date().toISOString(), cards: [], sources: [], actions: [] };
    setMsgs((m) => [...m, temp]);
    try {
      let id = active;
      if (!id) { const c = await api<{ id: string }>('/chat/conversations', { method: 'POST' }); id = c.id; setActive(id); }
      const r = await api<{ title: string; userMessage: ChatMsg; assistantMessage: ChatMsg }>(`/chat/conversations/${id}/messages`, { method: 'POST', json: { text: content, sources: [...activeSources], focusProductId } });
      setMsgs((m) => [...m.filter((x) => x.id !== temp.id), r.userMessage, r.assistantMessage]);
      setTitle(r.title); setFocusId(null); setFocusOverridden(false); convs.reload();
    } catch (e) {
      setMsgs((m) => m.filter((x) => x.id !== temp.id));
      setError({ msg: (e as Error).message, retry: content });
    } finally { setBusy(false); }
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } };

  function newChat() { setActive(null); setTitle('Nova conversa'); setMsgs([]); setError(null); setFocusId(null); setFocusOverridden(false); setSelected(new Set()); }
  async function togglePin(c: ConvItem) { setMenu(null); try { await api(`/chat/conversations/${c.id}`, { method: 'PATCH', json: { pinned: !c.pinned } }); convs.reload(); } catch (e) { toast((e as Error).message, 'error'); } }
  async function del(id: string) {
    setConfirmDel(null); setMenu(null);
    try { await api(`/chat/conversations/${id}`, { method: 'DELETE' }); if (id === active) newChat(); convs.reload(); } catch (e) { toast((e as Error).message, 'error'); }
  }
  async function execute(ids?: string[]) {
    if (!active) return;
    try {
      const r = await api<{ results: { ok: boolean; message: string }[] }>(`/chat/conversations/${active}/actions/execute`, { method: 'POST', json: { ids } });
      const ok = r.results.filter((x) => x.ok).length, bad = r.results.filter((x) => !x.ok);
      toast(`${ok} pedido(s) de reposição criado(s)${bad.length ? ` • ${bad.length} falhou: ${bad[0].message}` : ''}`, bad.length ? 'error' : 'ok');
      await load(active);
    } catch (e) { toast((e as Error).message, 'error'); }
  }
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const sel = pending.filter((a) => selected.has(a.id));
  const engine = ctx.data?.engine ?? 'motor-local';
  const toggleSource = (key: ChatContextSource) => setActiveSources((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const selectAllSources = () => setActiveSources(new Set(ctx.data?.sources.map((source) => source.key) ?? ['vendas', 'estoque', 'calendario', 'previsao']));
  const focusHasInventory = activeSources.has('estoque');
  const focusHasForecast = activeSources.has('previsao');
  const focusHasStatus = focusHasInventory && focusHasForecast;
  const gridClass = `chat-grid${historyVisible ? '' : ' hide-history'}${contextVisible ? '' : ' hide-context'}`;

  return (
    <div className="page" style={{ maxWidth: 1400 }}>
      <div className="page-head" style={{ alignItems: 'center' }}>
        <div><div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><h1 style={{ fontSize: 24 }}>Nexora IA</h1>
          <Badge tone={enabled ? 'success' : 'neutral'}>{enabled ? '● Online' : '○ Desativado'}</Badge><Badge tone="violet"><Sparkles size={11} style={{ verticalAlign: -1 }} /> {engine === 'ia-generativa' ? 'IA generativa ativa' : 'Motor local ativo'}</Badge></div>
          <p>Converse com a IA sobre o seu negócio. Ela usa seus dados de vendas, estoque e calendário.</p></div>
        <div className="chat-page-actions">
          {!historyVisible && <button className="btn btn-sm" aria-controls="chat-history" aria-expanded={false} onClick={() => setHistoryVisible(true)}><ChevronRight size={14} /> Histórico</button>}
          {!contextVisible && <button className="btn btn-sm" aria-controls="chat-context" aria-expanded={false} onClick={() => setContextVisible(true)}><ChevronLeft size={14} /> Dados em uso</button>}
          <button className="btn" onClick={newChat}><MessageSquarePlus size={14} /> Nova conversa</button><button className="btn btn-brand" style={{ padding: '8px 14px' }} onClick={() => setShowCfg(true)}><SlidersHorizontal size={14} /> Configurar IA</button>
        </div>
      </div>

      <div className={gridClass}>
        {/* ---- histórico ---- */}
        {historyVisible && <aside id="chat-history" className="card chat-side" aria-label="Histórico de conversas">
          <div className="chat-panel-heading"><h2>Histórico de conversas</h2><button className="icon-btn" aria-label="Ocultar histórico" aria-expanded={historyVisible} onClick={() => setHistoryVisible(false)}><ChevronLeft size={16} /></button></div>
          <div className="input-wrap"><Search size={15} /><input className="input" placeholder="Buscar no histórico…" aria-label="Buscar no histórico" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="conv-list">
            {convs.data?.length === 0 && <p className="muted" style={{ fontSize: 12, padding: 8 }}>{q ? 'Nada encontrado.' : 'Nenhuma conversa ainda. Faça sua primeira pergunta!'}</p>}
            {group(convs.data ?? []).map(([label, items]) => (
              <div key={label}><div className="conv-group">{label}</div>
                {items.map((c) => (
                  <div key={c.id} className={`conv${c.id === active ? ' on' : ''}`}>
                    <button className="conv-main" onClick={() => void load(c.id)} title={c.title}>{c.pinned && <Pin size={12} />}<span>{c.title}</span></button>
                    <button className="icon-btn" aria-label={`Opções de ${c.title}`} aria-expanded={menu === c.id} onClick={() => setMenu(menu === c.id ? null : c.id)}><MoreVertical size={14} /></button>
                    {menu === c.id && <div className="menu" role="menu">
                      <button role="menuitem" onClick={() => void togglePin(c)}><Pin size={13} /> {c.pinned ? 'Desafixar' : 'Fixar'}</button>
                      {confirmDel === c.id ? <button role="menuitem" className="tone-danger" onClick={() => void del(c.id)}><Trash2 size={13} /> Confirmar exclusão</button> : <button role="menuitem" onClick={() => setConfirmDel(c.id)}><Trash2 size={13} /> Excluir</button>}
                    </div>}
                  </div>))}</div>))}
          </div>
          <div className="subtle" style={{ fontSize: 11, borderTop: '1px solid var(--border)', paddingTop: 10 }}>Histórico salvo por {settings.data?.retentionDays ?? 60} dias</div>
        </aside>}

        {/* ---- conversa ---- */}
        <section className="card chat-main" aria-label="Conversa">
          <div className="chat-head"><span className="logo-mark" style={{ width: 34, height: 34, fontSize: 16 }}>N</span><div style={{ minWidth: 0 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</b><small className="muted">{user?.business.name} • {msgs.length} mensagens</small></div></div>
          {!enabled && <div className="callout" style={{ margin: 12 }}>O Copilot está desativado. <button className="btn btn-sm" onClick={() => setShowCfg(true)}>Ativar em Configurar IA</button></div>}
          <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-label="Mensagens">
            {msgs.length === 0 && !busy && (
              <div className="chat-empty"><span className="logo-mark" style={{ width: 52, height: 52, fontSize: 24 }}>N</span><h2>Olá, {user?.name.split(' ')[0]}! Como posso ajudar?</h2><p className="muted">Pergunte sobre compras, estoque, vendas ou previsão. Respondo com os números reais do seu negócio.</p></div>)}
            {msgs.map((m) => m.role === 'user' ? (
              <div className="msg user" key={m.id}><div><div className="bubble user">{m.content}</div><div className="msg-meta" style={{ textAlign: 'right' }}>{hhmm(m.createdAt)} • {user?.name}</div></div><span className="avatar sm">{user?.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span></div>
            ) : (
              <div className="msg" key={m.id}><span className="logo-mark" style={{ width: 30, height: 30, fontSize: 14 }}>N</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="bubble ai"><p style={{ whiteSpace: 'pre-wrap' }}><Rich text={m.content} /></p>
                    {m.cards.length > 0 && <div className="cards">{m.cards.map((c: ChatCard) => (
                      <button key={c.productId} className={`pcard${focusProductId === c.productId ? ' focused' : ''}`} onClick={() => { setFocusId(c.productId); setFocusOverridden(true); }} aria-label={`Ver ${c.name} em foco`}>
                        <span className="row-title" style={{ justifyContent: 'space-between', width: '100%' }}><span>{c.name.split(' (')[0]}</span>{c.status && <Badge tone={STATUS_META[c.status].tone}>{STATUS_META[c.status].label}</Badge>}</span>
                        {c.currentStock !== undefined && <small className="muted">Estoque {num(c.currentStock)} {c.unit}</small>}
                        {c.coverageDays !== undefined && <small className="muted">Cobertura {covText(c.coverageDays)}</small>}
                        {c.dailyDemand !== undefined && <small className="muted">Demanda {num1(c.dailyDemand).replace('.', ',')} {c.unit}/dia</small>}
                        {(c.suggestedOrder ?? 0) > 0 && <small className="subtle">Sugestão: {num(c.suggestedOrder ?? 0)} {c.unit}</small>}
                      </button>))}</div>}
                  </div>
                  <div className="msg-meta">{hhmm(m.createdAt)}{m.confidence !== undefined && <> • Confiança do modelo: <b>{m.confidence}%</b></>}{m.engine && <> • {m.engine === 'ia-generativa' ? 'IA generativa' : 'Motor local'}</>}</div>
                  {m.sources.length > 0 && <div className="srcs">{m.sources.map((s) => <span key={s} className="chip">{s}</span>)}</div>}
                </div></div>
            ))}
            {busy && <div className="msg"><span className="logo-mark" style={{ width: 30, height: 30, fontSize: 14 }}>N</span><div className="bubble ai typing" aria-label="A IA está respondendo"><i /><i /><i /></div></div>}
            {error && <ErrorBox message={error.msg} onRetry={() => void send(error.retry)} />}
          </div>
          <div className="chat-foot">
            <div className="sugg"><span className="subtle" style={{ fontSize: 11 }}>Sugestões:</span>{SUGGESTIONS.map((s) => <button key={s} className="chip" disabled={busy || !enabled || activeSources.size === 0} onClick={() => void send(s)}>{s}</button>)}</div>
            <div className="composer"><textarea className="input" rows={2} maxLength={1000} placeholder="Pergunte ao Nexora IA sobre compras, estoque, vendas ou previsão…" aria-label="Mensagem" value={text} disabled={!enabled || activeSources.size === 0} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
              <button className="btn btn-brand send" aria-label="Enviar mensagem" disabled={!text.trim() || busy || !enabled || activeSources.size === 0} onClick={() => void send(text)}><SendHorizontal size={18} /></button></div>
            {activeSources.size === 0 && <div className="subtle" style={{ fontSize: 11, textAlign: 'center' }}>Selecione ao menos uma fonte em Dados em uso para enviar uma pergunta.</div>}
            <div className="subtle" style={{ fontSize: 11, textAlign: 'center' }}>O Nexora IA pode cometer erros. Verifique informações importantes antes de fechar pedidos.</div>
          </div>
        </section>

        {/* ---- painéis ---- */}
        {contextVisible && <aside id="chat-context" className="chat-right" aria-label="Contexto da conversa">
          <div className="card"><div className="chat-panel-heading"><div><h2>Dados em uso</h2><p>Escolha quais dados podem ser usados na próxima resposta.</p></div><button className="icon-btn" aria-label="Ocultar dados em uso" aria-expanded={contextVisible} onClick={() => setContextVisible(false)}><ChevronRight size={16} /></button></div>
            <div className="source-list">{ctx.data?.sources.map((s) => {
              const isActive = activeSources.has(s.key);
              return <label key={s.key} className={`src source-option${isActive ? ' active' : ''}`}>
                <span className="source-option-head"><input type="checkbox" checked={isActive} onChange={() => toggleSource(s.key)} /><b>{s.label}</b><Badge tone={isActive ? 'success' : 'neutral'}>{isActive ? 'Em uso' : 'Desativado'}</Badge></span>
                <small className="muted">{s.detail}</small>
              </label>;
            })}</div>
            <button className="btn btn-sm source-all" onClick={selectAllSources} disabled={(ctx.data?.sources.length ?? 0) === activeSources.size}>Selecionar todas as fontes</button>
          </div>

          <div className="card"><div className="card-head focus-head" style={{ marginBottom: 10 }}><h2 style={{ fontSize: 14, display: 'flex', gap: 6, alignItems: 'center' }}><Target size={14} color="var(--violet)" /> Produto em foco</h2>
              <select className="input focus-select" aria-label="Selecionar produto em foco" value={focusProductId ?? ''} onChange={(e) => { setFocusId(e.target.value || null); setFocusOverridden(true); }}>
                <option value="">Sem produto em foco</option>{focusOptions.map((product) => <option key={product.productId} value={product.productId}>{product.name.split(' (')[0]}</option>)}
              </select>
            </div>
            {!focusProductId || !focus.data ? <p className="muted" style={{ fontSize: 12 }}>Faça uma pergunta ou selecione um produto citado para ver os detalhes.</p> : <>
              <b>{focus.data.name.split(' (')[0]}</b> {focusHasStatus && <Badge tone={STATUS_META[focus.data.status].tone}>{STATUS_META[focus.data.status].label}</Badge>}
              <div className="subtle" style={{ fontSize: 11, margin: '2px 0 10px' }}>SKU: {focus.data.sku}</div>
              <div className="grid-2" style={{ gap: 8 }}>
                {focusHasInventory && <><div className="stat"><small>Estoque atual</small><b>{num(focus.data.currentStock)} {focus.data.unit}</b></div><div className="stat"><small>Preço</small><b className="tone-success">{money(focus.data.price)}</b></div><div className="stat"><small>Prazo do fornecedor</small><b>{focus.data.leadTimeDays} dias</b></div></>}
                {focusHasForecast && <div className="stat"><small>Giro médio</small><b>{num1(focus.data.avgDailySales).replace('.', ',')} {focus.data.unit}/dia</b></div>}
                {focusHasStatus && <div className="stat"><small>Cobertura</small><b className={`cov-${focus.data.status}`}>{covText(focus.data.coverageDays)}</b></div>}
              </div></>}</div>

          <div className="card"><div className="card-head" style={{ marginBottom: 10 }}><h2 style={{ fontSize: 14, display: 'flex', gap: 6, alignItems: 'center' }}><ListChecks size={14} color="var(--accent)" /> Ações da conversa</h2><Badge tone="primary">{pending.length} pendentes</Badge></div>
            {actions.length === 0 ? <p className="muted" style={{ fontSize: 12 }}>Quando a IA recomendar pedidos, eles aparecem aqui. Nada é executado sem a sua confirmação.</p> : <>
              <div style={{ display: 'grid', gap: 8 }}>{actions.map((a) => (
                <label key={a.id} className={`opt${a.status === 'executada' ? ' done' : ''}`}><input type="checkbox" disabled={a.status === 'executada'} checked={a.status === 'executada' || selected.has(a.id)} onChange={() => toggle(a.id)} /><span>{a.label}{a.status === 'executada' && <small className="tone-success"><Check size={11} style={{ verticalAlign: -1 }} /> Pedido criado</small>}</span></label>))}</div>
              <button className="btn btn-block" style={{ marginTop: 12, background: 'var(--success)', borderColor: 'var(--success)', color: '#fff' }} disabled={pending.length === 0} onClick={() => void execute(sel.length ? sel.map((a) => a.id) : undefined)}>{sel.length ? `Executar selecionadas (${sel.length})` : 'Executar todas as ações'}</button></>}</div>
        </aside>}
      </div>

      {showCfg && <AiSettingsModal engine={engine} onClose={() => setShowCfg(false)} onSaved={() => { settings.reload(); ctx.reload(); }} onHistoryCleared={() => { newChat(); convs.reload(); }} />}
    </div>
  );
}
