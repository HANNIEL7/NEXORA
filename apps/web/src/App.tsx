import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Skeleton } from './components/ui';
import { useAuth } from './lib/auth';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { Chat } from './pages/Chat';
import { Estoque } from './pages/Estoque';
import { Onboarding } from './pages/Onboarding';
import { Previsao } from './pages/Previsao';
import { Vendas } from './pages/Vendas';
import { Placeholder } from './pages/Placeholder';
import { Register } from './pages/Register';

/** Barreira de rota: sem login → /login; login sem onboarding → /onboarding. */
function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <div className="page"><Skeleton h={200} /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.onboardingDone) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

function OnboardingGate() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.onboardingDone) return <Navigate to="/" replace />;
  return <Onboarding />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/cadastro" element={<Register />} />
      <Route path="/onboarding" element={<OnboardingGate />} />
      <Route element={<Protected />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="previsao" element={<Previsao />} />
          <Route path="estoque" element={<Estoque />} />
          <Route path="vendas" element={<Vendas />} />
          <Route path="chat" element={<Chat />} />
          <Route path="mercado" element={<Placeholder title="Mercado" />} />
          <Route path="recomendacoes" element={<Placeholder title="Recomendações" />} />
          <Route path="relatorios" element={<Placeholder title="Relatórios" />} />
          <Route path="alertas" element={<Placeholder title="Alertas" />} />
          <Route path="configuracoes" element={<Placeholder title="Configurações" />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
