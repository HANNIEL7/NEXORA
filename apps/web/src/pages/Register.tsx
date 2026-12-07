import { ArrowRight, Building2, Lock, Mail, Store, User as UserIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogoMark } from '../components/Logo';
import { useAuth } from '../lib/auth';

const SEGMENTS = ['Supermercado / Mercado de bairro', 'Mercearia / Empório', 'Padaria', 'Hortifruti', 'Farmácia', 'Loja de conveniência', 'Outro'];
const BENEFITS = [
  ['Previsão de demanda com IA', 'Algoritmos preditivos adaptados ao padrão de consumo local.'],
  ['Alertas automáticos contra ruptura', 'Avisos de reabastecimento antes de o produto acabar.'],
  ['Gestão de estoque e vendas', 'Cobertura em dias, pedidos de reposição e produtos parados.'],
];

/** Pontuação simples (0-4) só para dar feedback visual; a regra real (mín. 8) é validada no servidor. */
function strength(pw: string) {
  return [pw.length >= 8, /[A-Z]/.test(pw) && /[a-z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)].filter(Boolean).length;
}

export function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', businessName: '', segment: '', password: '' });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const score = strength(f.password);

  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setBusy(true);
    try { await register({ ...f, segment: f.segment || undefined }); nav('/onboarding', { replace: true }); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <header className="auth-head">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LogoMark /><b className="display" style={{ color: 'var(--text)', fontSize: 18 }}>NEXORA</b></div>
        <span>Já tem uma conta Nexora? <Link to="/login" className="btn btn-sm">Fazer Login</Link></span>
      </header>
      <div className="auth-body">
        <section className="card" style={{ display: 'grid', gap: 18, padding: 28 }}>
          <span className="chip" style={{ width: 'fit-content', color: 'var(--accent)' }}><i />TESTE GRÁTIS DE 14 DIAS • SEM CARTÃO</span>
          <h1 style={{ fontSize: 32 }}>Comece seu teste gratuito de 14 dias sem compromisso</h1>
          <p className="muted">Elimine rupturas de estoque, antecipe tendências de compras e acelere os lucros do seu varejo com inteligência artificial preditiva.</p>
          <div className="checks">{BENEFITS.map(([t, d]) => <div className="check" key={t}><span className="kpi-ico" aria-hidden>✓</span><div><b>{t}</b><span>{d}</span></div></div>)}</div>
        </section>

        <form className="card auth-card" onSubmit={submit} noValidate>
          <div><h2>Crie sua conta Nexora</h2><p className="muted" style={{ fontSize: 12 }}>Descubra o potencial preditivo para o seu comércio.</p></div>
          <div className="field"><label htmlFor="n">Nome completo *</label><div className="input-wrap"><UserIcon size={16} /><input id="n" className="input" placeholder="Carlos Mendes" value={f.name} onChange={set('name')} autoComplete="name" required /></div></div>
          <div className="field"><label htmlFor="e">E-mail comercial *</label><div className="input-wrap"><Mail size={16} /><input id="e" className="input" type="email" placeholder="gerencia@saojosevarejo.com" value={f.email} onChange={set('email')} autoComplete="email" required /></div></div>
          <div className="field"><label htmlFor="b">Nome do estabelecimento *</label><div className="input-wrap"><Store size={16} /><input id="b" className="input" placeholder="Mercadinho São José" value={f.businessName} onChange={set('businessName')} required /></div></div>
          <div className="field"><label htmlFor="s">Segmento do negócio</label><div className="input-wrap"><Building2 size={16} /><select id="s" className="input" value={f.segment} onChange={set('segment')}><option value="">Selecione seu segmento…</option>{SEGMENTS.map((s) => <option key={s}>{s}</option>)}</select></div></div>
          <div className="field"><label htmlFor="p">Criar senha forte *</label><div className="input-wrap"><Lock size={16} /><input id="p" className="input" type="password" placeholder="Mínimo 8 caracteres" value={f.password} onChange={set('password')} autoComplete="new-password" required /></div>
            <div className="strength" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} className={i < score ? 'on' : ''} />)}</div></div>
          <label className="check" style={{ alignItems: 'center' }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>Concordo com os Termos de Serviço e reconheço a Política de Privacidade da Nexora.</span></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="btn btn-brand btn-block" disabled={busy || !agree || !f.name || !f.email || !f.businessName || f.password.length < 8}>{busy ? 'Criando conta…' : <>Criar Minha Conta Grátis <ArrowRight size={16} /></>}</button>
        </form>
      </div>
      <footer className="auth-foot"><span>© 2026 Nexora Tecnologias S.A.</span></footer>
    </div>
  );
}
