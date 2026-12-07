import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { InjectDataSource, TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AiController } from './ai/ai.controller';
import { AiSettingsService } from './ai/ai-settings.service';
import { AuthController } from './auth/auth.controller';
import { ChatController } from './chat/chat.controller';
import { ChatService } from './chat/chat.service';
import { AuthService } from './auth/auth.service';
import { JwtAuthGuard } from './common/auth';
import { AlertsService } from './dashboard/alerts.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { ALL_ENTITIES } from './database/entities';
import { seedDatabase } from './database/seed-data';
import { ForecastController } from './forecast/forecast.controller';
import { ForecastService } from './forecast/forecast.service';
import { InsightsService } from './forecast/insights.service';
import { InventoryController } from './inventory/inventory.controller';
import { InventoryService } from './inventory/inventory.service';
import { SalesController } from './sales/sales.controller';
import { SalesService } from './sales/sales.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({ type: 'better-sqlite3', database: process.env.DB_PATH ?? 'nexora.sqlite', entities: ALL_ENTITIES, synchronize: true }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
    JwtModule.register({ global: true, secret: process.env.JWT_SECRET ?? 'dev-secret-troque-em-producao', signOptions: { expiresIn: '7d' } }),
  ],
  controllers: [AuthController, InventoryController, SalesController, ForecastController, DashboardController, AiController, ChatController],
  providers: [AuthService, AiSettingsService, ChatService, ForecastService, InsightsService, InventoryService, SalesService, AlertsService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule implements OnModuleInit {
  constructor(@InjectDataSource() private ds: DataSource) {}
  /** Primeira execução: popula o banco com dados de demonstração (Mercadinho São José). */
  async onModuleInit() { await seedDatabase(this.ds); }
}
