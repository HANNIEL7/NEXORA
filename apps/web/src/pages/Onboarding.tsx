import { ArrowRight, FileSpreadsheet, FlaskConical, Plug } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogoMark } from '../components/Logo';
import { useToast } from '../components/ui';
import { useAuth } from '../lib/auth';

type Source = 'pdv' | 'planilha' | 'demo';
const OPTIONS: { id: Source; icon: typeof Plug; title: string; text: string; tag?: string }[] = [
  { id: 'pdv', icon: Plug, title: 'Conectar ao PDV / ERP', text: 'Integração automática com o seu sistema de caixa para importar vendas em tempo real.', tag: 'Recomendado' },
  { id: 'planilha', icon: FileSpreadsheet, title: 'Importar Planilha ou XML', text: 'Envie arquivos Excel/CSV ou notas fiscais eletrônicas de forma simples.' },
  { id: 'demo', icon: FlaskConical, title: 'Explorar com Dados Demo', text: 'Navegue por um comércio fictício para conhecer os relatórios antes de sincronizar.', tag: 'Test-drive' },
];

export function Onboarding() {
  const { user, completeOnboarding } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [source, setSource] = useState<Source>('demo');
  const [busy, setBusy] = useState(false);

  async function finish() {
    setBusy(true);
    try { await completeOnboarding(source); nav('/', { replace: true }); }
    catch (e) { toast((e as Error).message, 'error'); setBusy(false); }
  }

  return (
    <div className="auth">
      <header className="auth-head"><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LogoMark /><b className="display" style={{ color: 'var(--text)', fontSize: 18 }}>NEXORA</b></div>
        <button className="btn btn-ghost" onClick={finish} disabled={busy}>Pular para a plataforma →</button></header>
      <div style={{ maxWidth: 980, margin: '0 auto', padding: '8px 24px 32px', display: 'grid', gap: 24, width: '100%' }}>
        <div style={{ textAlign: 'center', display: 'grid', gap: 10 }}>
          <span className="chip" style={{ margin: '0 auto' }}><i />Conta criada para {user?.business.name} • Configuração rápida</span>
          <h1 style={{ fontSize: 36 }}>Bem-vindo à Nexora, <span className="grad-text">{user?.name.split(' ')[0]}!</span><br />Vamos turbinar a gestão do seu comércio.</h1>
          <p className="muted" style={{ maxWidth: 600, margin: '0 auto' }}>Para que a inteligência da Nexora comece a operar, precisamos do histórico de vendas e compras do seu comércio. Selecione uma opção:</p>
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          {OPTIONS.map(({ id, icon: Icon, title, text, tag }) => (
            <button key={id} type="button" className="choice" aria-pressed={source === id} onClick={() => setSource(id)}>
              <span className="kpi-ico"><Icon size={18} /></span>
              <span style={{ flex: 1 }}><b>{title}</b> {tag && <span className="badge badge-primary">{tag}</span>}<span className="muted" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>{text}</span></span>
            </button>
          ))}
        </div>
        <p className="subtle" style={{ fontSize: 12, textAlign: 'center' }}>Nesta versão, as integrações com PDV e planilha ainda não estão ativas: qualquer opção abre o ambiente com os dados de demonstração.</p>
        <div style={{ textAlign: 'center' }}><button className="btn btn-brand" onClick={finish} disabled={busy}>{busy ? 'Abrindo…' : <>Concluir e Acessar Plataforma <ArrowRight size={16} /></>}</button></div>
      </div>
    </div>
  );
}
