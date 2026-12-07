import { Column, CreateDateColumn, Entity, Index, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';

/** Estabelecimento (multi-tenant simples: todo dado pertence a um Business). */
@Entity()
export class Business {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() name: string;
  @Column({ nullable: true }) segment: string;
  @CreateDateColumn() createdAt: Date;
  @OneToMany(() => User, (u) => u.business) users: User[];
  @OneToMany(() => Product, (p) => p.business) products: Product[];
}

@Entity()
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() name: string;
  @Index({ unique: true }) @Column() email: string;
  @Column() passwordHash: string;
  @Column({ default: 'Proprietário' }) role: string;
  @Column({ default: false }) onboardingDone: boolean;
  @Column({ nullable: true }) dataSource: string; // pdv | planilha | demo
  @Column() businessId: string;
  @ManyToOne(() => Business, (b) => b.users) business: Business;
}

@Entity()
export class Product {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() sku: string;
  @Column() name: string;
  @Column() brand: string;
  @Column() category: string;
  @Column({ default: 'un' }) unit: string; // pct | un | cx | gf ...
  @Column({ type: 'integer' }) currentStock: number;
  @Column({ type: 'integer' }) minStock: number;
  @Column({ type: 'float' }) price: number;
  @Column({ type: 'float' }) cost: number;
  @Column({ type: 'integer', default: 3 }) leadTimeDays: number; // prazo de entrega do fornecedor
  @Column({ type: 'integer', default: 0 }) inTransit: number; // já pedido e a caminho
  @Index() @Column() businessId: string;
  @ManyToOne(() => Business, (b) => b.products) business: Business;
}

/** Venda diária agregada por produto (granularidade ideal para previsão). */
@Entity()
@Index(['productId', 'date'], { unique: true })
export class DailySale {
  @PrimaryGeneratedColumn('increment') id: number;
  @Column() productId: string;
  @Column() businessId: string;
  @Column({ type: 'varchar', length: 10 }) date: string; // YYYY-MM-DD
  @Column({ type: 'integer' }) quantity: number;
  @Column({ type: 'float' }) revenue: number;
  @Column({ type: 'integer', default: 1 }) baskets: number; // nº de cestas (para ticket médio)
}

/** Pedido de reposição gerado pelo botão "Repor". */
@Entity()
export class PurchaseOrder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() productId: string;
  @Column() businessId: string;
  @Column({ type: 'integer' }) quantity: number;
  @Column({ default: 'pendente' }) status: string; // pendente | recebido | cancelado
  @CreateDateColumn() createdAt: Date;
}

/** Alertas resolvidos/dispensados pelo usuário (os alertas em si são calculados em tempo real). */
@Entity()
export class DismissedAlert {
  @PrimaryGeneratedColumn('increment') id: number;
  @Column() businessId: string;
  @Column() alertKey: string;
}

/** Preferências da IA por empresa (tela "Configurar IA"). */
@Entity()
export class AiSettings {
  @PrimaryGeneratedColumn('increment') id: number;
  @Index({ unique: true }) @Column() businessId: string;
  @Column({ default: 'equilibrado' }) profile: string; // conservador | equilibrado | economico
  @Column({ default: true }) copilotEnabled: boolean;
  @Column({ default: 'direto' }) tone: string; // direto | analitico
  @Column({ default: true }) showConfidence: boolean;
  @Column({ default: true }) showSources: boolean;
  @Column({ default: true }) quickActions: boolean;
  @Column({ type: 'integer', default: 60 }) retentionDays: number;
}

@Entity()
export class Conversation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() businessId: string;
  @Column() userId: string;
  @Column() title: string;
  @Column({ default: false }) pinned: boolean;
  @CreateDateColumn() createdAt: Date;
  @Column({ type: 'datetime' }) updatedAt: Date;
}

@Entity()
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() conversationId: string;
  @Column() businessId: string;
  @Column() role: string; // user | assistant
  @Column({ type: 'text' }) content: string;
  @Column({ type: 'text', nullable: true }) payload: string | null; // JSON: cards, sources, confidence, engine
  @Column({ type: 'integer' }) seq: number; // ordem dentro da conversa (createdAt tem só precisão de segundos)
  @CreateDateColumn() createdAt: Date;
}

/** Ação sugerida pela IA. NUNCA é executada sozinha: só vira pedido quando o usuário confirma. */
@Entity()
export class ChatAction {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() conversationId: string;
  @Column() messageId: string;
  @Column() businessId: string;
  @Column() productId: string;
  @Column({ type: 'integer' }) quantity: number;
  @Column() label: string;
  @Column({ default: 'pendente' }) status: string; // pendente | executada
}

export const ALL_ENTITIES = [Business, User, Product, DailySale, PurchaseOrder, DismissedAlert, AiSettings, Conversation, ChatMessage, ChatAction];
