import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ForecastService } from './forecast.service';

/** forma adverbial correta em português: "às sextas", "aos sábados" */
const DAY_PLURAL = ['aos domingos', 'às segundas', 'às terças', 'às quartas', 'às quintas', 'às sextas', 'aos sábados'];

/** Variações abaixo de 5% são ruído: o texto diz "estável" em vez de inventar uma tendência. */
export const STABLE_BAND = 5;

export interface InsightResult {
  headline: string;
  body: string;
  trendPct: number;
  confidence: number;
  transactions: number;
  recommendations: string[];
  source: 'ia-generativa' | 'motor-estatistico';
}

/**
 * "Previsão Inteligente": os NÚMEROS vêm do motor estatístico (determinístico e auditável).
 * Se houver ANTHROPIC_API_KEY, um LLM apenas REDIGE o texto a partir desses números.
 * Assim a IA nunca "inventa" valores — ela só explica o que o modelo calculou.
 */
@Injectable()
export class InsightsService {
  private log = new Logger(InsightsService.name);
  constructor(private forecast: ForecastService, private config: ConfigService) {}

  async getInsight(businessId: string, horizon = 7): Promise<InsightResult> {
    const demand = await this.forecast.getDemand(businessId);
    const total = demand.total;
    const transactions = total.history.reduce((a, b) => a + b, 0);
    if (transactions <= 0) {
      return {
        headline: 'Aguardando histórico de vendas',
        body: 'Registre vendas para que a Nexora identifique tendências e sazonalidade da demanda.',
        trendPct: 0, confidence: 0, transactions: 0, recommendations: [], source: 'motor-estatistico',
      };
    }

    const rows = await this.forecast.getRows(businessId, horizon);

    const next = total.points.slice(0, horizon).reduce((a, p) => a + p.value, 0);
    const prev = total.history.slice(-horizon).reduce((a, b) => a + b, 0);
    const trendPct = prev > 0 ? (next / prev - 1) * 100 : 0;

    const idx = total.weekdayIdx;
    const peakDays = idx
      .map((v, i) => ({ v, i }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 2)
      .sort((a, b) => a.i - b.i)
      .map((x) => DAY_PLURAL[x.i]);

    const critical = rows.filter((r) => r.status === 'critico');
    const rising = [...rows].filter((r) => r.trendPct > 8).sort((a, b) => b.trendPct - a.trendPct).slice(0, 3);
    const facts = {
      horizonDays: horizon,
      trendPct: +trendPct.toFixed(1),
      peakDays,
      criticalItems: critical.map((c) => c.name),
      risingItems: rising.map((r) => `${r.name} (+${r.trendPct.toFixed(0)}%)`),
      modelAccuracy: +total.accuracy.toFixed(1),
    };

    const base: InsightResult = {
      headline: Math.abs(trendPct) < STABLE_BAND
        ? `Demanda estável nos próximos ${horizon} dias (${trendPct >= 0 ? '+' : '−'}${Math.abs(trendPct).toFixed(0)}%)`
        : `${trendPct >= 0 ? 'Aumento' : 'Queda'} de procura de ${Math.abs(trendPct).toFixed(0)}% nos próximos ${horizon} dias`,
      body:
        `O padrão semanal mostra picos de venda ${peakDays[0]} e ${peakDays[1]}. ` +
        (rising.length ? `Itens acelerando: ${rising.map((r) => r.name.split(' (')[0]).join(', ')}. ` : '') +
        (critical.length ? `Atenção à cobertura de ${critical.map((c) => c.name.split(' (')[0]).join(', ')}.` : 'Os estoques seguem confortáveis.'),
      trendPct, confidence: Math.round(total.accuracy), transactions,
      recommendations: critical.slice(0, 3).map((c) => `Repor ${c.name}: sugerimos ${c.suggestedOrder} ${c.unit}.`),
      source: 'motor-estatistico',
    };

    const key = this.config.get<string>('ANTHROPIC_API_KEY');
    if (!key) return base;
    try {
      const llm = await this.narrate(key, facts);
      return { ...base, headline: llm.headline || base.headline, body: llm.body || base.body, recommendations: llm.recommendations?.length ? llm.recommendations : base.recommendations, source: 'ia-generativa' };
    } catch (e) {
      this.log.warn(`LLM indisponível, usando texto do motor estatístico: ${(e as Error).message}`);
      return base;
    }
  }

  private async narrate(apiKey: string, facts: Record<string, unknown>) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({
        model: this.config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5',
        max_tokens: 500,
        system:
          'Você é o analista de demanda da Nexora para pequenos comércios brasileiros. Use APENAS os números fornecidos; ' +
          'nunca invente valores. Responda SOMENTE com JSON: {"headline": string (até 60 caracteres), "body": string (até 220 caracteres, tom direto e simples), "recommendations": string[] (até 3 ações curtas)}.',
        messages: [{ role: 'user', content: JSON.stringify(facts) }],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: any = await res.json();
    const text: string = data.content?.find((c: any) => c.type === 'text')?.text ?? '{}';
    return JSON.parse(text.replace(/```json|```/g, '').trim()) as { headline?: string; body?: string; recommendations?: string[] };
  }
}
