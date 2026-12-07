import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Auth, AuthPayload } from '../common/auth';
import { ChatService } from './chat.service';
import { CHAT_CONTEXT_SOURCE_KEYS, ChatContextSource } from './chat.types';

class SendDto {
  @IsString() @MinLength(1) @MaxLength(1000) text: string;
  @IsOptional() @IsArray() @ArrayMaxSize(CHAT_CONTEXT_SOURCE_KEYS.length) @IsIn(CHAT_CONTEXT_SOURCE_KEYS, { each: true }) sources?: ChatContextSource[];
  @IsOptional() @IsString() @MaxLength(80) focusProductId?: string;
}
class PatchDto { @IsOptional() @IsString() @MaxLength(80) title?: string; @IsOptional() @IsBoolean() pinned?: boolean; }
class ExecuteDto { @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) ids?: string[]; }

@Controller('chat')
export class ChatController {
  constructor(private svc: ChatService) {}
  @Get('conversations') list(@Auth() u: AuthPayload, @Query('q') q?: string) { return this.svc.list(u.businessId, q); }
  @Post('conversations') create(@Auth() u: AuthPayload) { return this.svc.create(u.businessId, u.sub); }
  @Get('conversations/:id') get(@Auth() u: AuthPayload, @Param('id') id: string) { return this.svc.get(u.businessId, id); }
  @Patch('conversations/:id') patch(@Auth() u: AuthPayload, @Param('id') id: string, @Body() dto: PatchDto) { return this.svc.patch(u.businessId, id, dto); }
  @Delete('conversations/:id') remove(@Auth() u: AuthPayload, @Param('id') id: string) { return this.svc.remove(u.businessId, id); }
  @Post('conversations/:id/messages') send(@Auth() u: AuthPayload, @Param('id') id: string, @Body() dto: SendDto) { return this.svc.send(u.businessId, u.sub, id, dto.text, dto.sources, dto.focusProductId); }
  @Post('conversations/:id/actions/execute') execute(@Auth() u: AuthPayload, @Param('id') id: string, @Body() dto: ExecuteDto) { return this.svc.execute(u.businessId, id, dto.ids); }
  @Delete('history') clear(@Auth() u: AuthPayload) { return this.svc.clearAll(u.businessId); }
  @Get('context') context(@Auth() u: AuthPayload) { return this.svc.context(u.businessId); }
  @Get('product/:id') product(@Auth() u: AuthPayload, @Param('id') id: string) { return this.svc.productFocus(u.businessId, id); }
}
