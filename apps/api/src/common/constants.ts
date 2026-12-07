/** Regras de negócio centralizadas: uma única fonte de verdade para status de estoque. */
export type StockStatus = 'critico' | 'atencao' | 'saudavel' | 'excesso';

export const COVERAGE_RULES = {
  criticalAtOrBelowDays: 3,
  attentionBelowDays: 6,
  fallbackAttentionBelowDays: 7,
  excessAboveDays: 30,
};

export function statusFromInventory(days: number, currentStock: number, minStock: number): StockStatus {
  if (days > COVERAGE_RULES.excessAboveDays) return 'excesso';
  if (days <= COVERAGE_RULES.criticalAtOrBelowDays) return 'critico';
  if (days > COVERAGE_RULES.criticalAtOrBelowDays && days < COVERAGE_RULES.attentionBelowDays) return 'atencao';
  if (currentStock > minStock) return 'saudavel';
  if (days < COVERAGE_RULES.fallbackAttentionBelowDays) return 'atencao';
  return 'saudavel';
}

export const DAY_MS = 86_400_000;

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  return isoDate(new Date(new Date(iso + 'T12:00:00Z').getTime() + n * DAY_MS));
}
/** "Hoje" no fuso de Brasília — o servidor pode rodar em UTC, mas o comércio vive em horário local. */
export function today(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: process.env.TZ_BUSINESS ?? 'America/Sao_Paulo' });
}

/** Perfil de decisão do negócio (tela Configurar IA): quantos dias de cobertura o pedido sugerido deve garantir além do prazo do fornecedor. */
export type Profile = 'conservador' | 'equilibrado' | 'economico';
export const COVER_TARGET_DAYS: Record<Profile, number> = { conservador: 21, equilibrado: 14, economico: 7 };
export const targetDaysFor = (p?: string) => COVER_TARGET_DAYS[(p as Profile) ?? 'equilibrado'] ?? 14;
