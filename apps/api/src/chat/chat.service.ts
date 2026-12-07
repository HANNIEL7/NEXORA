import { BadRequestException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { calendarContext, WEEKDAY_PLURAL } from '../common/calendar';
import { targetDaysFor, today } from '../common/constants';
import { AiSettingsService } from '../ai/ai-settings.service';
import { ChatAction, ChatMessage, Conversation } from '../database/entities';
import { ForecastService, ProductForecastRow } from '../forecast/forecast.service';
import { InventoryService } from '../inventory/inventory.service';
import { SalesService } from '../sales/sales.service';
import { CHAT_CONTEXT_SOURCE_KEYS, ChatContextSource, ChatSettings, Reply, Snapshot } from './chat.types';
import { finalize } from './finalize';
import { askLlm } from './llm';
import { localAnswer } from './local-answer';
import { selectChatContext } from './context-selection';

@Injectable()
export class ChatService {
  private log = new Logger(ChatService.name);
  private hits = new Map<string, number[]>();

  constructor(
    @InjectRepository(Conversation) private convs: Repository<Conversation>,
    @InjectRepository(ChatMessage) private msgs: Repository<ChatMessage>,
    @InjectRepository(ChatAction) private actions: Repository<ChatAction>,
    private forecast: ForecastService, private sales: SalesService, private inventory: InventoryService,
    private aiSettings: AiSettingsService, private config: ConfigService,
  ) {}

  /** Freio simples de custo/abuso: 20 mensagens por minuto por empresa. */
  private throttle(businessId: string) {
    const now = Date.now();
    const recent = (this.hits.get(businessId) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 20) throw new HttpException('Muitas mensagens em pouco tempo. Aguarde um instante.', 429);
    this.hits.set(businessId, [...recent, now]);
  }

  async buildSnapshot(businessId: string): Promise<Snapshot> {
    const [demand, rows, settings, sum, top, slow] = await Promise.all([
      this.forecast.getDemand(businessId), this.forecast.getRows(businessId, 7), this.aiSettings.get(businessId),
      this.sales.summary(businessId, 30), this.sales.top(businessId, 30, 5), this.sales.slow(businessId),
    ]);
    const t = demand.total;
    const next7 = t.points.slice(0, 7).reduce((a, p) => a + p.value, 0);
    const prev7 = t.history.slice(-7).reduce((a, b) => a + b, 0);
    const peakDays = t.weekdayIdx.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).slice(0, 2).sort((a, b) => a.i - b.i).map((x) => WEEKDAY_PLURAL[x.i]);
    const day = today();
    return {
      today: day, calendar: calendarContext(day), profile: settings.profile as Snapshot['profile'], targetDays: targetDaysFor(settings.profile),
      accuracy: t.accuracy, trendPct: prev7 > 0 ? (next7 / prev7 - 1) * 100 : 0, peakDays, rows,
      sales30: { revenue: sum.revenue, vsPrevPct: sum.revenueVsPrevPct, volume: sum.volume },
      top: top.map((x) => ({ productId: x.productId, name: x.name, quantity: x.quantity, revenue: x.revenue, sharePct: x.sharePct })),
      slow: slow.items.map((x) => ({ productId: x.productId, name: x.name, stock: x.stock, unit: x.unit, daysIdle: x.daysIdle, tiedCapital: x.tiedCapital })), tiedCapital: slow.tiedCapital,
    };
  }

  // ---------- conversas ----------
  private async own(businessId: string, id: string) {
    const c = await this.convs.findOne({ where: { id, businessId } });
    if (!c) throw new NotFoundException('Conversa não encontrada');
    return c;
  }

  /** Retenção: conversas sem atividade além do prazo configurado são apagadas. */
  private async purgeExpired(businessId: string) {
    const { retentionDays } = await this.aiSettings.get(businessId);
    const old = await this.convs.find({ where: { businessId, updatedAt: LessThan(new Date(Date.now() - retentionDays * 86_400_000)) } });
    if (old.length) await this.removeMany(businessId, old.map((c) => c.id));
  }
  private async removeMany(businessId: string, ids: string[]) {
    await this.actions.delete({ businessId, conversationId: In(ids) });
    await this.msgs.delete({ businessId, conversationId: In(ids) });
    await this.convs.delete({ businessId, id: In(ids) });
  }

  async list(businessId: string, q?: string) {
    await this.purgeExpired(businessId);
    let all = await this.convs.find({ where: { businessId }, order: { updatedAt: 'DESC' } });
    if (q) { const n = q.toLowerCase(); all = all.filter((c) => c.title.toLowerCase().includes(n)); }
    return [...all.filter((c) => c.pinned), ...all.filter((c) => !c.pinned)].map((c) => ({ id: c.id, title: c.title, pinned: c.pinned, updatedAt: c.updatedAt }));
  }
  create(businessId: string, userId: string) { return this.convs.save({ businessId, userId, title: 'Nova conversa', updatedAt: new Date() }); }
  async patch(businessId: string, id: string, dto: { title?: string; pinned?: boolean }) {
    const c = await this.own(businessId, id);
    if (dto.title !== undefined) c.title = dto.title.trim().slice(0, 80) || c.title;
    if (dto.pinned !== undefined) c.pinned = dto.pinned;
    return this.convs.save(c);
  }
  async remove(businessId: string, id: string) { await this.own(businessId, id); await this.removeMany(businessId, [id]); return { ok: true }; }
  async clearAll(businessId: string) { const all = await this.convs.find({ where: { businessId } }); if (all.length) await this.removeMany(businessId, all.map((c) => c.id)); return { removed: all.length }; }

  private async toDto(businessId: string, rows: ChatMessage[]) {
    const s = await this.aiSettings.get(businessId);
    const acts = rows.length ? await this.actions.find({ where: { businessId, messageId: In(rows.map((r) => r.id)) } }) : [];
    return rows.map((m) => {
      const p = m.payload ? JSON.parse(m.payload) : {};
      return {
        id: m.id, role: m.role, content: m.content, createdAt: m.createdAt, cards: p.cards ?? [], engine: p.engine,
        sources: s.showSources ? p.sources ?? [] : [], confidence: s.showConfidence ? p.confidence : undefined,
        actions: acts.filter((a) => a.messageId === m.id).map((a) => ({ id: a.id, label: a.label, status: a.status, productId: a.productId, quantity: a.quantity })),
      };
    });
  }
  async get(businessId: string, id: string) {
    const c = await this.own(businessId, id);
    const rows = await this.msgs.find({ where: { conversationId: id, businessId }, order: { seq: 'ASC' } });
    return { id: c.id, title: c.title, pinned: c.pinned, messages: await this.toDto(businessId, rows) };
  }

  // ---------- conversa com a IA ----------
  async send(businessId: string, userId: string, conversationId: string, text: string, sources?: ChatContextSource[], focusProductId?: string) {
    const settings = await this.aiSettings.get(businessId);
    if (!settings.copilotEnabled) throw new ForbiddenException('O Copilot está desativado em Configurar IA → Chat.');
    const requestedSources = sources ?? [...CHAT_CONTEXT_SOURCE_KEYS];
    if (!requestedSources.length) throw new BadRequestException('Selecione ao menos uma fonte de dados para conversar com o Nexora IA.');
    this.throttle(businessId);
    const conv = await this.own(businessId, conversationId);
    const history = await this.msgs.find({ where: { conversationId, businessId }, order: { seq: 'ASC' } });
    const question = text.trim();
    const seq = history.length;

    const userMsg = await this.msgs.save({
      conversationId, businessId, role: 'user', content: question,
      payload: JSON.stringify({ sources: requestedSources, focusProductId }), seq: seq + 1,
    });
    const snap = selectChatContext(await this.buildSnapshot(businessId), requestedSources, focusProductId);
    const cs: ChatSettings = { tone: settings.tone as ChatSettings['tone'], showConfidence: settings.showConfidence, showSources: settings.showSources, quickActions: settings.quickActions };
    const requestedSourceSet = new Set(requestedSources);
    const isFullContext = CHAT_CONTEXT_SOURCE_KEYS.every((source) => requestedSourceSet.has(source));
    let historyTurnMatches = isFullContext;
    const compatibleHistory = history.filter((message) => {
      if (message.role === 'user') {
        let priorSources: string[] | undefined;
        try { priorSources = message.payload ? JSON.parse(message.payload).sources : undefined; } catch { priorSources = undefined; }
        historyTurnMatches = priorSources
          ? priorSources.length === requestedSources.length && requestedSources.every((source) => priorSources!.includes(source))
          : isFullContext;
      }
      return historyTurnMatches;
    });

    let reply: Reply;
    const key = this.config.get<string>('ANTHROPIC_API_KEY');
    if (key) {
      try {
        const raw = await askLlm({ apiKey: key, model: this.config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5', history: compatibleHistory.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })), question, snapshot: snap, settings: cs });
        reply = finalize(raw, snap, cs, 'ia-generativa');
      } catch (e) {
        this.log.warn(`IA generativa indisponível (${(e as Error).message}); usando o motor local.`);
        reply = finalize(localAnswer(question, snap, cs), snap, cs, 'motor-local');
      }
    } else {
      reply = finalize(localAnswer(question, snap, cs), snap, cs, 'motor-local');
    }

    const aiMsg = await this.msgs.save({ conversationId, businessId, role: 'assistant', content: reply.text, seq: seq + 2, payload: JSON.stringify({ cards: reply.cards, sources: reply.sources, confidence: reply.confidence, engine: reply.engine }) });
    for (const a of reply.actions) await this.actions.save({ conversationId, messageId: aiMsg.id, businessId, productId: a.productId, quantity: a.quantity, label: a.label });
    conv.updatedAt = new Date();
    if (seq === 0) conv.title = question.slice(0, 48) + (question.length > 48 ? '…' : '');
    await this.convs.save(conv);
    const [u, a] = await this.toDto(businessId, [userMsg, aiMsg]);
    return { title: conv.title, userMessage: u, assistantMessage: a };
  }

  /** Executa (ou não) as ações sugeridas. Só roda o que o usuário mandou, e só o que ainda está pendente. */
  async execute(businessId: string, conversationId: string, ids?: string[]) {
    await this.own(businessId, conversationId);
    let pending = await this.actions.find({ where: { businessId, conversationId, status: 'pendente' } });
    if (ids?.length) pending = pending.filter((a) => ids.includes(a.id));
    const results: { id: string; ok: boolean; message: string }[] = [];
    for (const a of pending) {
      try {
        await this.inventory.replenish(businessId, a.productId, a.quantity);
        a.status = 'executada';
        await this.actions.save(a);
        results.push({ id: a.id, ok: true, message: a.label });
      } catch (e) { results.push({ id: a.id, ok: false, message: (e as Error).message }); }
    }
    return { results };
  }

  // ---------- painéis laterais ----------
  async context(businessId: string) {
    const [snap, settings] = await Promise.all([this.buildSnapshot(businessId), this.aiSettings.get(businessId)]);
    const lastSale = snap.rows.length ? snap.today : null;
    return {
      engine: this.config.get<string>('ANTHROPIC_API_KEY') ? 'ia-generativa' : 'motor-local', copilotEnabled: settings.copilotEnabled,
      sources: [
        { key: 'vendas', label: 'Vendas (120 dias)', detail: 'Histórico diário por produto', status: 'Ativo' },
        { key: 'estoque', label: 'Estoque atual', detail: `${snap.rows.length} SKUs monitorados`, status: 'Ativo' },
        { key: 'calendario', label: 'Calendário comercial', detail: `${snap.calendar.businessDay}º dia útil • 5º dia útil em ${snap.calendar.fifthBusinessDay.slice(8, 10)}/${snap.calendar.fifthBusinessDay.slice(5, 7)}`, status: 'Ativo' },
        { key: 'previsao', label: 'Previsão de demanda', detail: `Modelo Holt-Winters • acerto ${Math.round(snap.accuracy)}%`, status: 'Tempo real' },
      ], lastSale,
    };
  }

  async productFocus(businessId: string, productId: string) {
    const [demand, rows] = await Promise.all([this.forecast.getDemand(businessId), this.forecast.getRows(businessId, 7)]);
    const r: ProductForecastRow | undefined = rows.find((x) => x.productId === productId);
    const pd = demand.products.find((x) => x.product.id === productId);
    if (!r || !pd) throw new BadRequestException('Produto não encontrado');
    const last30 = pd.history.slice(-30);
    return { productId, name: r.name, sku: r.sku, brand: r.brand, unit: r.unit, status: r.status, currentStock: r.currentStock, avgDailySales: last30.reduce((a, b) => a + b, 0) / (last30.length || 1), coverageDays: r.coverageDays, price: r.price, leadTimeDays: r.leadTimeDays, suggestedOrder: r.suggestedOrder };
  }
}
