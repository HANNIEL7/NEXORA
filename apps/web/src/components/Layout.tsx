import { Bell, Bot, ChartNoAxesColumn, LayoutDashboard, LogOut, Package, PlusCircle, Settings, Sparkles, Store, TrendingUp, HelpCircle, ReceiptText } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/useApi';
import { LogoMark } from './Logo';

interface AlertItem { type: string }

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/previsao', label: 'Previsão de demanda', icon: TrendingUp },
  { to: '/estoque', label: 'Estoque', icon: Package, dot: 'ruptura' },
  { to: '/vendas', label: 'Vendas', icon: ReceiptText },
  { to: '/mercado', label: 'Mercado', icon: Store },
  { to: '/chat', label: 'Nexora IA', icon: Bot },
  { to: '/recomendacoes', label: 'Recomendações', icon: Sparkles },
  { to: '/relatorios', label: 'Relatórios', icon: ChartNoAxesColumn },
  { to: '/alertas', label: 'Alertas', icon: Bell, dot: 'any' },
];

export function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { data: alerts } = useApi<AlertItem[]>('/alerts');
  const hasDot = (rule?: string) => !!alerts && (rule === 'any' ? alerts.length > 0 : rule ? alerts.some((a) => a.type === rule) : false);
  const initials = (user?.name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand"><LogoMark size={40} /><div><div className="brand-name">NEXORA <span className="pro">PRO</span></div><div className="brand-sub">{user?.business.name}</div></div></div>
          <button className="btn btn-brand btn-block" onClick={() => nav('/estoque?novo=1')}><PlusCircle size={16} /> Novo Pedido</button>
          <nav aria-label="Principal" className="nav">
            {NAV.map(({ to, label, icon: Icon, end, dot }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <Icon size={17} aria-hidden /><span>{label}</span>
                {hasDot(dot) && <i className={`dot ${dot === 'any' || dot === 'ruptura' ? 'dot-danger' : ''}`} aria-label="Pendências" />}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="sidebar-foot">
          <div className="foot-links"><NavLink to="/configuracoes"><Settings size={14} /> Configurações</NavLink><a href="mailto:suporte@nexora.com.br"><HelpCircle size={14} /> Suporte</a></div>
          <div className="me"><span className="avatar">{initials}</span><div><div className="me-name">{user?.name}</div><div className="me-role">{user?.role} • Nexora</div></div>
            <button className="icon-btn" aria-label="Sair" onClick={() => { logout(); nav('/login'); }}><LogOut size={16} /></button></div>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}
