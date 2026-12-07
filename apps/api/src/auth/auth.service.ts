import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { seedBusinessData } from '../database/seed-data';
import { Business, User } from '../database/entities';
import { LoginDto, RegisterDto } from './dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Business) private businesses: Repository<Business>,
    private jwt: JwtService,
    private ds: DataSource,
  ) {}

  private async issue(u: User) {
    const business = await this.businesses.findOneByOrFail({ id: u.businessId });
    const token = await this.jwt.signAsync({ sub: u.id, businessId: u.businessId, name: u.name });
    return { token, user: this.publicUser(u, business) };
  }

  publicUser(u: User, b: Business) {
    return { id: u.id, name: u.name, email: u.email, role: u.role, onboardingDone: u.onboardingDone, business: { id: b.id, name: b.name, segment: b.segment } };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    if (await this.users.findOne({ where: { email } })) throw new ConflictException('E-mail já cadastrado');
    const business = await this.businesses.save({ name: dto.businessName, segment: dto.segment });
    const user = await this.users.save({ name: dto.name, email, passwordHash: await bcrypt.hash(dto.password, 10), businessId: business.id });
    return this.issue(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ where: { email: dto.email.toLowerCase().trim() } });
    // mesma mensagem para e-mail inexistente e senha errada: não revela quais e-mails existem
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) throw new UnauthorizedException('E-mail ou senha inválidos');
    return this.issue(user);
  }

  async me(userId: string) {
    const user = await this.users.findOneByOrFail({ id: userId });
    return this.publicUser(user, await this.businesses.findOneByOrFail({ id: user.businessId }));
  }

  /**
   * Conclui o onboarding. Como as integrações (PDV/planilha) ainda não existem, toda opção carrega os
   * dados de demonstração na empresa — só se ela ainda estiver vazia, para nunca sobrescrever dados reais.
   */
  async completeOnboarding(userId: string, dataSource: string) {
    const user = await this.users.findOneByOrFail({ id: userId });
    await seedBusinessData(this.ds, user.businessId);
    await this.users.update(userId, { onboardingDone: true, dataSource });
    return this.me(userId);
  }
}
