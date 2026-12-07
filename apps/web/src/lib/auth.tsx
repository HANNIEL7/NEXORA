import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, tokenStore } from './api';

export interface User {
  id: string; name: string; email: string; role: string; onboardingDone: boolean;
  business: { id: string; name: string; segment?: string };
}
interface AuthResponse { token: string; user: User }
export interface RegisterInput { name: string; email: string; businessName: string; segment?: string; password: string }

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  completeOnboarding: (dataSource: 'pdv' | 'planilha' | 'demo') => Promise<void>;
  logout: () => void;
}
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  // Ao abrir o app com um token salvo, confirma com o servidor quem é o usuário.
  useEffect(() => {
    if (!tokenStore.get()) return;
    api<User>('/auth/me').then(setUser).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, []);

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);
  useEffect(() => { // o cliente HTTP avisa quando o servidor devolve 401 (token expirado)
    window.addEventListener('nexora:logout', logout);
    return () => window.removeEventListener('nexora:logout', logout);
  }, [logout]);

  const value = useMemo<AuthCtx>(() => ({
    user, loading, logout,
    login: async (email, password) => { const r = await api<AuthResponse>('/auth/login', { method: 'POST', json: { email, password } }); tokenStore.set(r.token); setUser(r.user); return r.user; },
    register: async (input) => { const r = await api<AuthResponse>('/auth/register', { method: 'POST', json: input }); tokenStore.set(r.token); setUser(r.user); return r.user; },
    completeOnboarding: async (dataSource) => { setUser(await api<User>('/auth/onboarding', { method: 'PATCH', json: { dataSource } })); },
  }), [user, loading, logout]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return c;
}
