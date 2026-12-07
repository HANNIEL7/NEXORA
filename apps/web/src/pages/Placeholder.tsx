import { Hammer } from 'lucide-react';

/** Tela informativa para áreas ainda não implementadas. */
export function Placeholder({ title }: { title: string }) {
  return (
    <div className="page"><div className="card" style={{ textAlign: 'center', padding: 48, display: 'grid', gap: 10, justifyItems: 'center' }}>
      <Hammer size={28} color="var(--primary-text)" /><h1 style={{ fontSize: 22 }}>{title}</h1><p className="muted" style={{ maxWidth: 480 }}>EM DESENVOLVIMENTO</p></div></div>
  );
}
