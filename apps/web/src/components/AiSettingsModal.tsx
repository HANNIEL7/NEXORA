import { Cpu, Database, MessageSquare, RefreshCw, RotateCcw, ShieldCheck, SlidersHorizontal, Trash2, Zap, LineChart, Scale, Sparkles, Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { dayMonth, num1 } from '../lib/format';
import type { AiSettings } from '../lib/types';
import { useApi } from '../lib/useApi';
import { Badge, Modal, useToast } from './ui';

type Tab = 'geral' | 'dados' | 'chat';
interface Summary { skus: number; firstSale: string | null; lastSale: string | null; daysWithSales: number; accuracy: number; completenessPct: number }

const PROFILES = [
  { id: 'conservador', icon: ShieldCheck, title: 'Conservador', text: 'Foco em disponibilidade. Pede para cobrir 21 dias além do prazo do fornecedor.' },
  { id: 'equilibrado', icon: Scale, title: 'Equilibrado', text: 'Equilíbrio entre capital de giro e margem contra rupturas: cobre 14 dias.', tag: 'Recomendado' },
  { id: 'economico', icon: Zap, title: 'Econômico', text: 'Prioriza liquidez e giro rápido. Menor estoque médio: cobre 7 dias.' },
] as const;
const MODULES = [[Sparkles, 'Motor de Recomendações', 'Sugestões de compra e reposição'], [LineChart, 'Previsão de Demanda', 'Projeção temporal por sazonalidade'], [Bell, 'Detecção de Rupturas', 'Vigilância crítica da cobertura'], [Database, 'Chat com dados reais', 'Respostas baseadas no seu negócio']] as const;

export function AiSettingsModal({ engine, onClose, onSaved, onHistoryCleared }: { engine: 'ia-generativa' | 'motor-local'; onClose: () => void; onSaved: (s: AiSettings) => void; onHistoryCleared: () => void }) {
  const toast = useToast();
  const saved = useApi<AiSettings>('/ai/settings');
  const [draft, setDraft] = useState<AiSettings | null>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => { if (saved.data && !draft) setDraft(saved.data); }, [saved.data, draft]);
  const summary = useApi<Summary>(tab === 'dados' ? '/ai/data-summary' : null);
  const [analysis, setAnalysis] = useState<string | null>(null);

  if (!draft) return <Modal open onClose={onClose} title="Configurar IA Nexora"><p className="muted">Carregando…</p></Modal>;
  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) => setDraft({ ...draft, [k]: v });
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved.data);

  async function save() {
    setBusy(true);
    try { const s = await api<AiSettings>('/ai/settings', { method: 'PUT', json: draft }); toast('Configurações salvas'); onSaved(s); onClose(); }
    catch (e) { toast((e as Error).message, 'error'); setBusy(false); }
  }
  async function reset() {
    setBusy(true);
    try { const s = await api<AiSettings>('/ai/settings/reset', { method: 'POST' }); setDraft(s); onSaved(s); toast('Configurações restauradas ao padrão'); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function analyze() {
    setBusy(true);
    try { const r = await api<{ products: number; tookMs: number; accuracy: number }>('/ai/analyze', { method: 'POST' }); setAnalysis(`${r.products} produtos reanalisados em ${r.tookMs} ms • acerto ${num1(r.accuracy).replace('.', ',')}%`); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function clearHistory() {
    try { const r = await api<{ removed: number }>('/chat/history', { method: 'DELETE' }); toast(`${r.removed} conversa(s) apagada(s)`); setConfirmClear(false); onHistoryCleared(); }
    catch (e) { toast((e as Error).message, 'error'); }
  }

  const tabs: [Tab, string, typeof Cpu][] = [['geral', 'Geral', SlidersHorizontal], ['dados', 'Dados', Database], ['chat', 'Chat', MessageSquare]];
  const Check = ({ k, title, text }: { k: 'showConfidence' | 'showSources' | 'quickActions'; title: string; text: string }) => (
    <label className="opt"><input type="checkbox" checked={draft[k]} onChange={(e) => set(k, e.target.checked)} /><span><b>{title}</b><small>{text}</small></span></label>
  );

  return (
    <Modal open onClose={onClose} title="Configurar IA Nexora" width={720}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: -10 }}><Badge tone="success">{engine === 'ia-generativa' ? 'IA generativa ativa' : 'Motor local ativo'}</Badge><span className="muted" style={{ fontSize: 12 }}>Ajuste como a Nexora analisa seus dados e responde no chat.</span></div>
      <div className="tabs" role="tablist">{tabs.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}><Icon size={14} /> {label}</button>)}</div>

      {tab === 'geral' && <div style={{ display: 'grid', gap: 14 }}>
        <div className="panel"><div className="row" style={{ padding: 0 }}><div><b>Status do motor preditivo</b><div className="row-sub"><span className="tone-success">●</span> Operação normal • modelo Holt-Winters com sazonalidade semanal</div>{analysis && <div className="row-sub tone-success">✓ {analysis}</div>}</div><button className="btn btn-sm" onClick={analyze} disabled={busy}><RefreshCw size={13} /> Analisar agora</button></div></div>
        <div className="panel"><b>Perfil de decisão do negócio</b><p className="row-sub" style={{ margin: '2px 0 10px' }}>Define quantos dias de cobertura os pedidos sugeridos devem garantir. Vale para Previsão, Estoque, Dashboard e Chat.</p>
          <div style={{ display: 'grid', gap: 8 }}>{PROFILES.map(({ id, icon: Icon, title, text, ...r }) => (
            <button type="button" key={id} className="choice" aria-pressed={draft.profile === id} onClick={() => set('profile', id)}><span className="kpi-ico"><Icon size={16} /></span><span style={{ flex: 1 }}><b>{title}</b> {'tag' in r && <Badge tone="primary">{r.tag}</Badge>}<span className="muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>{text}</span></span></button>))}</div></div>
        <div className="panel"><b>Módulos acoplados à IA</b><div className="grid-2" style={{ marginTop: 10 }}>{MODULES.map(([Icon, t, d]) => <div className="row" key={t} style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 10 }}><div style={{ display: 'flex', gap: 10 }}><Icon size={16} color="var(--primary-text)" /><div><div className="row-title" style={{ fontSize: 13 }}>{t}</div><div className="row-sub">{d}</div></div></div><Badge tone="success">Ativo</Badge></div>)}</div></div>
      </div>}

      {tab === 'dados' && <div style={{ display: 'grid', gap: 14 }}>
        <div className="panel"><b>Dados disponíveis para a IA</b>
          {!summary.data ? <p className="muted">Carregando…</p> : <dl className="kv" style={{ marginTop: 10 }}>
            <dt>Produtos monitorados</dt><dd>{summary.data.skus} SKUs</dd>
            <dt>Dias com vendas registradas</dt><dd>{summary.data.daysWithSales}</dd>
            <dt>Período coberto</dt><dd>{summary.data.firstSale ? `${dayMonth(summary.data.firstSale)} a ${dayMonth(summary.data.lastSale!)}` : '—'}</dd>
            <dt>Itens com venda nos últimos 14 dias</dt><dd>{num1(summary.data.completenessPct).replace('.', ',')}%</dd>
            <dt>Acerto do modelo (teste de 14 dias)</dt><dd>{num1(summary.data.accuracy).replace('.', ',')}%</dd></dl>}</div>
        <p className="callout">Integrações com PDV/ERP, notas fiscais (XML) e planilhas ainda não estão disponíveis nesta versão: os dados vêm da base cadastrada na Nexora (demonstração). Quando elas existirem, aparecerão aqui.</p>
      </div>}

      {tab === 'chat' && <div style={{ display: 'grid', gap: 14 }}>
        <div className="panel"><label className="opt" style={{ border: 0, padding: 0 }}><input type="checkbox" role="switch" checked={draft.copilotEnabled} onChange={(e) => set('copilotEnabled', e.target.checked)} /><span><b>Copilot operacional</b><small>Quando desligado, o chat não responde novas perguntas.</small></span></label></div>
        <div className="panel"><b>Tom de resposta da IA</b><div className="grid-2" style={{ marginTop: 10 }}>
          <button type="button" className="choice" aria-pressed={draft.tone === 'direto'} onClick={() => set('tone', 'direto')}><Zap size={16} /><span><b>Direto & operacional</b> <Badge tone="primary">Recomendado</Badge><span className="muted" style={{ display: 'block', fontSize: 12 }}>Respostas curtas, com foco em ações imediatas.</span></span></button>
          <button type="button" className="choice" aria-pressed={draft.tone === 'analitico'} onClick={() => set('tone', 'analitico')}><LineChart size={16} /><span><b>Analítico & detalhado</b><span className="muted" style={{ display: 'block', fontSize: 12 }}>Mostra cálculos de cobertura, margem e precisão.</span></span></button></div></div>
        <div className="panel"><b>Transparência e dados nas respostas</b><div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
          <Check k="showConfidence" title="Exibir nível de confiança nas previsões" text="Mostra a precisão do modelo medida no seu histórico." />
          <Check k="showSources" title="Identificar fontes de dados" text="Indica quais dados (vendas, estoque, calendário) sustentam a resposta." />
          <Check k="quickActions" title="Sugerir ações rápidas no chat" text="Permite emitir pedidos de reposição a partir da resposta (sempre com sua confirmação)." /></div></div>
        <div className="panel"><b>Privacidade e histórico de conversas</b>
          <div className="row" style={{ padding: '10px 0 0' }}><div><div className="row-title" style={{ fontSize: 13 }}>Retenção do histórico</div><div className="row-sub">Conversas sem atividade além deste prazo são apagadas.</div></div>
            <select className="input" style={{ width: 'auto' }} aria-label="Retenção do histórico" value={draft.retentionDays} onChange={(e) => set('retentionDays', Number(e.target.value))}>{[30, 60, 90, 365].map((d) => <option key={d} value={d}>{d === 365 ? '1 ano' : `${d} dias`}</option>)}</select></div>
          {confirmClear ? <div className="callout" style={{ marginTop: 12, justifyContent: 'space-between' }}><span>Apagar <b>todas</b> as conversas? Isso não pode ser desfeito.</span><span style={{ display: 'flex', gap: 6 }}><button className="btn btn-sm" onClick={() => setConfirmClear(false)}>Cancelar</button><button className="btn btn-sm btn-danger" onClick={clearHistory}>Apagar tudo</button></span></div>
            : <button className="btn btn-sm" style={{ marginTop: 12, color: 'var(--danger)' }} onClick={() => setConfirmClear(true)}><Trash2 size={13} /> Limpar todo o histórico de conversas</button>}</div>
      </div>}

      <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
        <button className="btn btn-ghost" onClick={reset} disabled={busy}><RotateCcw size={13} /> Restaurar padrão</button>
        <span style={{ display: 'flex', gap: 8 }}><button className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={save} disabled={busy || !dirty}>Salvar configurações</button></span>
      </div>
    </Modal>
  );
}
