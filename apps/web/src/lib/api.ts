const TOKEN_KEY = 'nexora.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Fetch com token JWT, JSON e mensagens de erro em português vindas do NestJS. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = tokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.json !== undefined) { headers.set('Content-Type', 'application/json'); init.body = JSON.stringify(init.json); }
  let res: Response;
  try { res = await fetch(`/api${path}`, { ...init, cache: 'no-store', headers }); }
  catch { throw new ApiError(0, 'Não foi possível conectar ao servidor. Verifique se a API está rodando.'); }
  if (res.status === 401 && token) { tokenStore.clear(); window.dispatchEvent(new Event('nexora:logout')); }
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try { const b = await res.json(); msg = Array.isArray(b.message) ? b.message[0] : b.message ?? msg; } catch { /* corpo vazio */ }
    throw new ApiError(res.status, msg);
  }
  const ct = res.headers.get('content-type') ?? '';
  return (ct.includes('json') ? res.json() : res.text()) as Promise<T>;
}

/** Baixa um CSV protegido por token (um <a href> simples não enviaria o cabeçalho Authorization). */
export async function downloadCsv(path: string, filename: string) {
  const text = await api<string>(path);
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
