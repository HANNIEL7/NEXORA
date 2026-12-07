import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { Auth, AuthPayload, Public } from '../common/auth';
import { AuthService } from './auth.service';
import { LoginDto, OnboardingDto, RegisterDto } from './dto';

@Controller('auth')
export class AuthController {
  constructor(private svc: AuthService) {}
  @Public() @Post('register') register(@Body() dto: RegisterDto) { return this.svc.register(dto); }
  @Public() @Post('login') login(@Body() dto: LoginDto) { return this.svc.login(dto); }
  @Get('me') me(@Auth() u: AuthPayload) { return this.svc.me(u.sub); }
  @Patch('onboarding') onboarding(@Auth() u: AuthPayload, @Body() dto: OnboardingDto) { return this.svc.completeOnboarding(u.sub, dto.dataSource); }
}
