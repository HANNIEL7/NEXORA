/**
 * MOTOR DE PREVISÃO DA NEXORA — Holt-Winters aditivo com tendência amortecida.
 *
 * Por que este modelo?
 *  - Vendas de varejo têm 3 ingredientes: NÍVEL (média atual), TENDÊNCIA (sobe/desce)
 *    e SAZONALIDADE SEMANAL (sábado vende mais que terça).
 *  - Holt-Winters modela exatamente esses três, é leve (roda em milissegundos),
 *    explicável em uma apresentação e não precisa de GPU nem de treino pesado.
 *
 * Equações (t = dia atual, m = 7 dias):
 *   nível_t     = α · (y_t − sazonal_{t−m}) + (1−α) · (nível_{t−1} + φ·tend_{t−1})
 *   tend_t      = β · (nível_t − nível_{t−1}) + (1−β) · φ·tend_{t−1}
 *   sazonal_t   = γ · (y_t − nível_t) + (1−γ) · sazonal_{t−m}
 *   previsão_{t+h} = nível_t + (φ+φ²+…+φ^h)·tend_t + sazonal_{t+h−m}
 */

export interface HWParams {
  alpha: number;
  beta: number;
  gamma: number;
  phi: number;
}

export interface HWModel {
  level: number;
  trend: number;
  seasonals: number[];
  params: HWParams;
  residualStd: number;
  /** posição do próximo dia dentro do ciclo sazonal */
  nextSeasonIndex: number;
}

export interface ForecastPoint {
  step: number;
  value: number;
  lower: number;
  upper: number;
}

const SEASON = 7;
const Z_80 = 1.2816; // z-score para intervalo de confiança de 80%

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
}

/** Ajusta o modelo para um conjunto de parâmetros e devolve o estado final + erro. */
function runModel(y: number[], p: HWParams) {
  const m = SEASON;
  const season1 = y.slice(0, m);
  const season2 = y.slice(m, 2 * m);
  let level = mean(season1);
  let trend = (mean(season2) - mean(season1)) / m;
  const seasonals = season1.map((v) => v - level);
  let sse = 0;
  const residuals: number[] = [];

  for (let t = m; t < y.length; t++) {
    const s = seasonals[t % m];
    const fitted = level + p.phi * trend + s;
    const err = y[t] - fitted;
    residuals.push(err);
    sse += err * err;

    const prevLevel = level;
    level = p.alpha * (y[t] - s) + (1 - p.alpha) * (prevLevel + p.phi * trend);
    trend = p.beta * (level - prevLevel) + (1 - p.beta) * p.phi * trend;
    seasonals[t % m] = p.gamma * (y[t] - level) + (1 - p.gamma) * s;
  }
  return { level, trend, seasonals, sse, residuals, next: y.length % m };
}

/** Busca em grade (grid search) pelos melhores α, β, γ minimizando o erro de 1 passo. */
export function fitHoltWinters(y: number[]): HWModel {
  if (y.length < SEASON * 2) {
    throw new Error(`Histórico insuficiente: precisamos de ao menos ${SEASON * 2} dias.`);
  }
  const grid = {
    alpha: [0.1, 0.2, 0.35, 0.5],
    beta: [0.01, 0.05, 0.1],
    gamma: [0.1, 0.25, 0.4],
  };
  let best: { params: HWParams; run: ReturnType<typeof runModel> } | null = null;
  for (const alpha of grid.alpha)
    for (const beta of grid.beta)
      for (const gamma of grid.gamma) {
        const params = { alpha, beta, gamma, phi: 0.96 };
        const run = runModel(y, params);
        if (!best || run.sse < best.run.sse) best = { params, run };
      }
  const { params, run } = best!;
  const std = Math.sqrt(mean(run.residuals.map((r) => r * r)));
  return {
    level: run.level,
    trend: run.trend,
    seasonals: run.seasonals,
    params,
    residualStd: std,
    nextSeasonIndex: run.next,
  };
}

/** Projeta `horizon` dias à frente com faixa de confiança que se alarga com o tempo. */
export function forecastHoltWinters(model: HWModel, horizon: number): ForecastPoint[] {
  const { level, trend, seasonals, params, residualStd, nextSeasonIndex } = model;
  const out: ForecastPoint[] = [];
  let dampSum = 0;
  for (let h = 1; h <= horizon; h++) {
    dampSum += Math.pow(params.phi, h);
    const s = seasonals[(nextSeasonIndex + h - 1) % SEASON];
    const value = Math.max(0, level + dampSum * trend + s);
    // incerteza cresce com a raiz do horizonte (aproximação clássica)
    const sigma = residualStd * Math.sqrt(1 + (h - 1) * params.alpha * params.alpha);
    out.push({
      step: h,
      value,
      lower: Math.max(0, value - Z_80 * sigma),
      upper: value + Z_80 * sigma,
    });
  }
  return out;
}

/**
 * Backtest honesto: treina SEM os últimos `holdout` dias, prevê esses dias
 * e compara com o que realmente aconteceu. Acurácia = 100% − WAPE.
 */
export function backtestAccuracy(y: number[], holdout = 14): number {
  if (y.length < SEASON * 2 + holdout) return 0;
  const train = y.slice(0, y.length - holdout);
  const actual = y.slice(y.length - holdout);
  const preds = forecastHoltWinters(fitHoltWinters(train), holdout);
  const absErr = actual.reduce((acc, a, i) => acc + Math.abs(a - preds[i].value), 0);
  const total = actual.reduce((acc, a) => acc + a, 0);
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, (1 - absErr / total) * 100));
}

/** Índice sazonal por dia da semana (1.0 = média). Útil para o insight "pico sexta/sábado". */
export function weekdayIndex(dates: string[], y: number[]): number[] {
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  dates.forEach((d, i) => {
    const dow = new Date(d + 'T12:00:00Z').getUTCDay();
    sums[dow] += y[i];
    counts[dow]++;
  });
  const avg = mean(y) || 1;
  return sums.map((s, i) => (counts[i] ? s / counts[i] / avg : 1));
}
