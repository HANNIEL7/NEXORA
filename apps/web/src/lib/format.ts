const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const int = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const dec1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export const money = (v: number) => brl.format(v);
export const num = (v: number) => int.format(v);
export const num1 = (v: number) => dec1.format(v);
export const signedPct = (v: number, digits = 1) => `${v >= 0 ? '+' : ''}${v.toFixed(digits).replace('.', ',')}%`;
export const shortDate = (iso: string) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const dayMonth = (iso: string) => { const [, m, d] = iso.split('-'); return `${d} ${MONTHS[Number(m) - 1]}`; };

export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
