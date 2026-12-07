import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type Tone = 'danger' | 'warning' | 'success' | 'primary' | 'accent' | 'violet' | 'neutral';

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => <span className={`badge badge-${tone}`}>{children}</span>;

export function Segmented<T extends string | number>({ options, value, onChange, label }: { options: { value: T; label: string; disabled?: boolean; title?: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" disabled={o.disabled} title={o.title} aria-pressed={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export const Skeleton = ({ h = 80 }: { h?: number }) => <div className="skeleton" style={{ height: h }} aria-hidden />;

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="errorbox" role="alert"><span>{message}</span>{onRetry && <button className="btn btn-ghost" onClick={onRetry}>Tentar novamente</button>}</div>;
}

/* ---- Toasts: feedback rápido após uma ação (ex.: pedido criado) ---- */
const ToastCtx = createContext<(msg: string, tone?: 'ok' | 'error') => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; tone: 'ok' | 'error' }[]>([]);
  const push = useCallback((msg: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, tone }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{items.map((i) => <div key={i.id} className={`toast toast-${i.tone}`}>{i.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}

/** Janela modal usando o <dialog> nativo: já traz foco preso, tecla Esc e fundo bloqueado. */
export function Modal({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" style={{ width }} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={title}>
      {open && <div className="modal-body"><div className="card-head"><h2>{title}</h2><button className="icon-btn" aria-label="Fechar" onClick={onClose}>✕</button></div>{children}</div>}
    </dialog>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const list = [...set].sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="Paginação">
      <button className="btn btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>‹ Anterior</button>
      {list.map((p, i) => <span key={p}>{i > 0 && p - list[i - 1] > 1 && <span className="subtle">… </span>}<button className={`btn btn-sm ${p === page ? 'btn-primary' : ''}`} aria-current={p === page ? 'page' : undefined} onClick={() => onChange(p)}>{p}</button></span>)}
      <button className="btn btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Próximo ›</button>
    </nav>
  );
}
