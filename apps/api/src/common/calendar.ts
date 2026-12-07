/** Contexto de calendário comercial (fuso já resolvido: recebe datas ISO "YYYY-MM-DD"). */
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const WEEKDAY_PLURAL = ['aos domingos', 'às segundas', 'às terças', 'às quartas', 'às quintas', 'às sextas', 'aos sábados'];

const utc = (iso: string) => new Date(iso + 'T12:00:00Z');
const isBusinessDay = (d: Date) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6;

/** N-ésimo dia útil do mês (seg–sex; feriados não são considerados). */
export function nthBusinessDay(year: number, month0: number, n: number): string {
  let count = 0;
  for (let day = 1; day <= 31; day++) {
    const d = new Date(Date.UTC(year, month0, day, 12));
    if (d.getUTCMonth() !== month0) break;
    if (isBusinessDay(d) && ++count === n) return d.toISOString().slice(0, 10);
  }
  return `${year}-${String(month0 + 1).padStart(2, '0')}-01`;
}

export function businessDayNumber(iso: string): number {
  const d = utc(iso);
  let count = 0;
  for (let day = 1; day <= d.getUTCDate(); day++) if (isBusinessDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), day, 12)))) count++;
  return count;
}

export interface CalendarContext {
  weekday: string; dayOfMonth: number; businessDay: number;
  fifthBusinessDay: string; daysToFifth: number; // próximo 5º dia útil (pode ser do mês seguinte)
}

export function calendarContext(todayIso: string): CalendarContext {
  const d = utc(todayIso);
  let fifth = nthBusinessDay(d.getUTCFullYear(), d.getUTCMonth(), 5);
  if (fifth < todayIso) fifth = nthBusinessDay(d.getUTCFullYear(), d.getUTCMonth() + 1, 5);
  return {
    weekday: WEEKDAYS[d.getUTCDay()], dayOfMonth: d.getUTCDate(), businessDay: businessDayNumber(todayIso),
    fifthBusinessDay: fifth, daysToFifth: Math.round((utc(fifth).getTime() - d.getTime()) / 86_400_000),
  };
}
