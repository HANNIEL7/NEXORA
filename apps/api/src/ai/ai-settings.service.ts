import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { Repository } from 'typeorm';
import { AiSettings } from '../database/entities';

export class UpdateAiSettingsDto {
  @IsOptional() @IsIn(['conservador', 'equilibrado', 'economico']) profile?: string;
  @IsOptional() @IsBoolean() copilotEnabled?: boolean;
  @IsOptional() @IsIn(['direto', 'analitico']) tone?: string;
  @IsOptional() @IsBoolean() showConfidence?: boolean;
  @IsOptional() @IsBoolean() showSources?: boolean;
  @IsOptional() @IsBoolean() quickActions?: boolean;
  @IsOptional() @IsIn([30, 60, 90, 365]) retentionDays?: number;
}

export const AI_DEFAULTS = { profile: 'equilibrado', copilotEnabled: true, tone: 'direto', showConfidence: true, showSources: true, quickActions: true, retentionDays: 60 };

@Injectable()
export class AiSettingsService {
  constructor(@InjectRepository(AiSettings) private repo: Repository<AiSettings>) {}

  async get(businessId: string): Promise<AiSettings> {
    return (await this.repo.findOne({ where: { businessId } })) ?? this.repo.save({ businessId, ...AI_DEFAULTS });
  }
  async update(businessId: string, dto: UpdateAiSettingsDto) {
    const cur = await this.get(businessId);
    return this.repo.save({ ...cur, ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) });
  }
  async reset(businessId: string) {
    const cur = await this.get(businessId);
    return this.repo.save({ ...cur, ...AI_DEFAULTS });
  }
}
