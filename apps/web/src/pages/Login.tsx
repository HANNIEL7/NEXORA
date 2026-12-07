import { ArrowRight, Eye, EyeOff, HelpCircle, Lock, Mail, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogoMark } from '../components/Logo';
import { useAuth } from '../lib/auth';

const BARS = [38, 55, 48, 70, 100, 68, 30];
const DAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];

export function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.onboardingDone ? '/' : '/onboarding'} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setBusy(true);
    try { const u = await login(email, password); nav(u.onboardingDone ? '/' : '/onboarding', { replace: true }); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <header className="auth-head">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LogoMark /><div><b className="display" style={{ color: 'var(--text)', fontSize: 16 }}>NEXORA</b><div style={{ fontSize: 9, letterSpacing: '.08em' }}>PREVISÃO E INTELIGÊNCIA</div></div></div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}><span className="chip"><i />Sistemas 100% operacionais</span><a href="mailto:suporte@nexora.com.br"><HelpCircle size={13} style={{ verticalAlign: -2 }} /> Precisa de ajuda?</a></div>
      </header>

      <div className="auth-body">
        <section style={{ display: 'grid', gap: 20 }}>
          <span className="chip" style={{ width: 'fit-content', color: 'var(--accent)' }}><Sparkles size={12} /> Inteligência Artificial Preditiva</span>
          <h1>Previsões que transformam <span className="grad-text">estoque em lucro.</span></h1>
          <p className="muted" style={{ maxWidth: 480 }}>Antecipe demandas sazonais, reduza o desperdício e garanta que o produto certo esteja disponível no momento exato de compra.</p>
          <div className="card" style={{ display: 'grid', gap: 14, maxWidth: 520 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span className="kpi-ico"><TrendingUp size={16} /></span><div style={{ flex: 1 }}><div className="subtle" style={{ fontSize: 10, letterSpacing: '.05em' }}>ACURÁCIA PREDITIVA</div><b>Previsão semanal por produto</b></div><span className="badge badge-accent">Auto-ajuste IA</span></div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: 96 }} role="img" aria-label="Exemplo de demanda semanal: pico na sexta">
              {BARS.map((h, i) => <div key={DAYS[i]} style={{ flex: 1, textAlign: 'center' }}><div style={{ height: h, borderRadius: 4, background: i === 4 ? 'var(--surface-2)' : 'var(--primary-soft)', border: '1px solid var(--border)' }} /><small className="subtle" style={{ fontSize: 9, color: i === 4 ? 'var(--accent)' : undefined }}>{DAYS[i]}</small></div>)}
            </div>
          </div>
        </section>

        <form className="card auth-card" onSubmit={submit} noValidate>
          <div><h2>Acesse sua conta</h2><p className="muted" style={{ fontSize: 12 }}>Bem-vindo de volta! Insira suas credenciais.</p></div>
          <div className="field"><label htmlFor="email">E-mail comercial</label>
            <div className="input-wrap"><Mail size={16} /><input id="email" className="input" type="email" autoComplete="email" placeholder="gerente@sualoja.com.br" value={email} onChange={(e) => setEmail(e.target.value)} required /></div></div>
          <div className="field"><label htmlFor="pw">Senha de acesso</label>
            <div className="input-wrap"><Lock size={16} /><input id="pw" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" className="icon-btn" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setShow(!show)}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="btn btn-brand btn-block" disabled={busy || !email || !password}>{busy ? 'Entrando…' : <>Entrar na Plataforma <ArrowRight size={16} /></>}</button>
          <div className="subtle" style={{ fontSize: 11, textAlign: 'center' }}>Demo: jose@mercadinhosaojose.com.br / nexora123</div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <p className="muted" style={{ textAlign: 'center', fontSize: 12 }}>Não tem uma conta corporativa?<br /><Link to="/cadastro"><b>Cadastre-se gratuitamente</b></Link> (teste grátis de 14 dias)</p>
          <p className="subtle" style={{ textAlign: 'center', fontSize: 11 }}><ShieldCheck size={12} style={{ verticalAlign: -2 }} /> Conexão protegida e senha armazenada com hash</p>
        </form>
      </div>
      <footer className="auth-foot"><span>© 2026 Nexora Tecnologia S.A. Inteligência para o seu negócio crescer.</span></footer>
    </div>
  );
}
