import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Resend } from 'resend';
import { User, UserRole } from './user.entity';
import { RefreshToken } from './refresh-token.entity';
import { Invite } from './invite.entity';
import { Tenant } from '../tenants/tenant.entity';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { SendInviteDto } from './dto/send-invite.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateUserDirectDto } from './dto/create-user-direct.dto';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto';
import { REDIS_CLIENT } from '../../common/redis/redis.module';
import type Redis from 'ioredis';

@Injectable()
export class AuthService {
  private resend: Resend | null;

  constructor(
    @InjectRepository(User)
    private usersRepo: Repository<User>,
    @InjectRepository(RefreshToken)
    private refreshTokensRepo: Repository<RefreshToken>,
    @InjectRepository(Invite)
    private invitesRepo: Repository<Invite>,
    @InjectRepository(Tenant)
    private tenantsRepo: Repository<Tenant>,
    private jwtService: JwtService,
    private config: ConfigService,
    @Inject(REDIS_CLIENT) private redis: Redis,
  ) {
    const key = config.get<string>('RESEND_API_KEY');
    this.resend = key ? new Resend(key) : null;
  }

  async createUserDirect(tenantId: string, dto: CreateUserDirectDto) {
    let email = dto.email;
    if (!email) {
      if (dto.role !== 'student') {
        throw new BadRequestException('E-mail é obrigatório para este tipo de usuário');
      }
      const tenant = await this.tenantsRepo.findOne({ where: { id: tenantId } });
      email = `aluno-${crypto.randomBytes(4).toString('hex')}@sememail.${tenant?.slug ?? tenantId}.local`;
    }

    const exists = await this.usersRepo.findOne({ where: { tenantId, email } });
    if (exists) throw new ConflictException('E-mail já cadastrado nesta escola');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepo.create({
      tenantId,
      name: dto.name,
      email,
      role: dto.role as UserRole,
      passwordHash,
      emailVerified: true,
      birthDate: dto.birthDate ?? null,
      address: dto.address ?? null,
      notes: dto.notes ?? null,
      paymentDay: dto.paymentDay ?? null,
    });
    const saved = await this.usersRepo.save(user);
    return {
      id: saved.id, name: saved.name, email: saved.email, role: saved.role,
      birthDate: saved.birthDate, address: saved.address, notes: saved.notes, paymentDay: saved.paymentDay,
    };
  }

  async updateUserProfile(tenantId: string, userId: string, dto: UpdateUserProfileDto) {
    const user = await this.usersRepo.findOne({ where: { tenantId, id: userId } });
    if (!user) throw new UnauthorizedException();

    if (dto.name !== undefined) user.name = dto.name;
    if (dto.birthDate !== undefined) user.birthDate = dto.birthDate;
    if (dto.address !== undefined) user.address = dto.address;
    if (dto.notes !== undefined) user.notes = dto.notes;
    if (dto.paymentDay !== undefined) user.paymentDay = dto.paymentDay;

    const saved = await this.usersRepo.save(user);
    return {
      id: saved.id, name: saved.name, email: saved.email, role: saved.role,
      birthDate: saved.birthDate, address: saved.address, notes: saved.notes, paymentDay: saved.paymentDay,
    };
  }

  async adminSetPassword(tenantId: string, userId: string, newPassword: string) {
    const user = await this.usersRepo.findOne({ where: { tenantId, id: userId } });
    if (!user) throw new UnauthorizedException();

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.usersRepo.save(user);
    await this.refreshTokensRepo.update({ userId, revoked: false }, { revoked: true });
  }

  async signup(tenantId: string, dto: SignupDto) {
    const exists = await this.usersRepo.findOne({ where: { tenantId, email: dto.email } });
    if (exists) throw new ConflictException('E-mail já cadastrado nesta escola');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepo.create({ ...dto, tenantId, passwordHash, role: dto.role as UserRole });
    await this.usersRepo.save(user);
    return this.generateTokens(user);
  }

  async login(tenantId: string, dto: LoginDto) {
    const user = await this.usersRepo.findOne({ where: { tenantId, email: dto.email, deletedAt: IsNull() } });
    if (!user) throw new UnauthorizedException('Credenciais inválidas');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Credenciais inválidas');

    return this.generateTokens(user);
  }

  async loginMobile(dto: LoginDto) {
    const users = await this.usersRepo.find({ where: { email: dto.email, deletedAt: IsNull() } });

    const valid: User[] = [];
    for (const user of users) {
      const ok = await bcrypt.compare(dto.password, user.passwordHash);
      if (ok) valid.push(user);
    }

    if (valid.length === 0) throw new UnauthorizedException('Credenciais inválidas');

    if (valid.length > 1) {
      const tenants = await this.tenantsRepo.find({ where: { id: In(valid.map((u) => u.tenantId)) } });
      return {
        requireTenantSelection: true,
        tenants: tenants.map((t) => ({ slug: t.slug, name: t.name })),
      };
    }

    const user = valid[0];
    const tenant = await this.tenantsRepo.findOne({ where: { id: user.tenantId } });
    const tokens = await this.generateTokens(user);
    return { ...tokens, tenantSlug: tenant?.slug ?? '' };
  }

  async refresh(userId: string, rawToken: string) {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    let stored: RefreshToken | null = null;
    try {
      stored = await this.refreshTokensRepo.findOne({
        where: { userId, tokenHash, revoked: false },
        relations: { user: true },
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido ou expirado');
    }

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido ou expirado');
    }

    stored.revoked = true;
    await this.refreshTokensRepo.save(stored);
    return this.generateTokens(stored.user);
  }

  async logout(userId: string) {
    await this.refreshTokensRepo.update({ userId, revoked: false }, { revoked: true });
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    // Sem slug no fluxo de login (ver loginMobile) — resolve por e-mail em todos os
    // tenants; se o mesmo e-mail existir em mais de uma escola, cada uma recebe seu
    // próprio link. Sempre responde 200 para não vazar se o e-mail existe.
    const users = await this.usersRepo.find({ where: { email: dto.email } });
    if (users.length === 0) return;

    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';

    for (const user of users) {
      const token = crypto.randomBytes(32).toString('hex');
      const redisKey = `reset:${token}`;
      await this.redis.setex(redisKey, 86400, `${user.tenantId}:${user.id}`); // TTL 24h

      const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
      const tenant = await this.tenantsRepo.findOne({ where: { id: user.tenantId } });
      const subject = tenant ? `Redefinir senha — ${tenant.name}` : 'Redefinir senha — Reforços Escolares';

      if (this.resend) {
        await this.resend.emails.send({
          from: 'noreply@reforcos.app',
          to: user.email,
          subject,
          html: `<p>Clique no link abaixo para redefinir sua senha (válido por 24h):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        });
      } else {
        // Dev sem RESEND_API_KEY configurada
        console.log(`[AUTH] reset link (${tenant?.slug ?? user.tenantId}): ${resetUrl}`);
      }
    }
  }

  async resetPassword(dto: ResetPasswordDto) {
    const redisKey = `reset:${dto.token}`;
    const stored = await this.redis.get(redisKey);
    if (!stored) throw new BadRequestException('Token inválido ou expirado');

    const [tenantId, userId] = stored.split(':');
    const user = await this.usersRepo.findOne({ where: { id: userId, tenantId } });
    if (!user) throw new BadRequestException('Token inválido ou expirado');

    user.passwordHash = await bcrypt.hash(dto.password, 10);
    await this.usersRepo.save(user);
    await this.redis.del(redisKey);
    await this.refreshTokensRepo.update({ userId, revoked: false }, { revoked: true });
  }

  async sendInvite(tenantId: string, tenantSlug: string, invitedById: string, dto: SendInviteDto) {
    const exists = await this.usersRepo.findOne({ where: { tenantId, email: dto.email } });
    if (exists) throw new ConflictException('Usuário já cadastrado com esse e-mail');

    const plainToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(plainToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.invitesRepo.delete({ tenantId, email: dto.email, status: 'pending' });

    await this.invitesRepo.save(
      this.invitesRepo.create({ tenantId, email: dto.email, role: dto.role, token: tokenHash, invitedById, expiresAt, status: 'pending' }),
    );

    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';
    const acceptUrl = `${frontendUrl}/accept-invite?token=${plainToken}&slug=${tenantSlug}`;
    const roleLabel: Record<string, string> = { teacher: 'Professor', student: 'Aluno', guardian: 'Responsável' };

    if (this.resend) {
      await this.resend.emails.send({
        from: 'noreply@orbytecno.com.br',
        to: dto.email,
        subject: `Convite para ${roleLabel[dto.role] ?? dto.role} — Reforços Escolares`,
        html: `<p>Você foi convidado para o Reforços Escolares como <strong>${roleLabel[dto.role] ?? dto.role}</strong>.</p><p>Clique no link abaixo para criar sua conta (válido por 7 dias):</p><p><a href="${acceptUrl}">${acceptUrl}</a></p>`,
      });
    } else {
      console.log(`[INVITE] link: ${acceptUrl}`);
    }
  }

  async acceptInvite(dto: AcceptInviteDto) {
    const tokenHash = crypto.createHash('sha256').update(dto.token).digest('hex');
    const invite = await this.invitesRepo.findOne({ where: { token: tokenHash, status: 'pending' } });

    if (!invite || invite.expiresAt < new Date()) {
      throw new BadRequestException('Convite inválido ou expirado');
    }

    const exists = await this.usersRepo.findOne({ where: { tenantId: invite.tenantId, email: invite.email } });
    if (exists) throw new ConflictException('Usuário já cadastrado com esse e-mail');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepo.create({
      tenantId: invite.tenantId,
      email: invite.email,
      name: dto.name,
      role: invite.role as UserRole,
      passwordHash,
      emailVerified: true,
    });
    await this.usersRepo.save(user);

    invite.status = 'accepted';
    await this.invitesRepo.save(invite);

    return this.generateTokens(user);
  }

  listUsers(tenantId: string, role?: string) {
    const where: any = { tenantId, deletedAt: IsNull() };
    if (role) where.role = role;
    return this.usersRepo.find({
      where,
      order: { name: 'ASC' },
      select: {
        id: true, name: true, email: true, role: true,
        birthDate: true, address: true, notes: true, paymentDay: true,
      },
    });
  }

  async deleteUser(tenantId: string, userId: string, requestingUserId: string) {
    if (userId === requestingUserId) {
      throw new BadRequestException('Você não pode excluir sua própria conta');
    }

    const user = await this.usersRepo.findOne({ where: { tenantId, id: userId, deletedAt: IsNull() } });
    if (!user) throw new UnauthorizedException();

    user.deletedAt = new Date();
    await this.usersRepo.save(user);
    await this.refreshTokensRepo.update({ userId, revoked: false }, { revoked: true });
  }

  async getProfile(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    return { id: user.id, name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl };
  }

  async updateProfile(userId: string, dto: { name?: string; email?: string; currentPassword?: string; newPassword?: string }) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    if (dto.newPassword) {
      if (!dto.currentPassword) throw new BadRequestException('Informe a senha atual para alterar a senha');
      const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
      if (!valid) throw new BadRequestException('Senha atual incorreta');
      user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    }

    if (dto.name) user.name = dto.name;
    if (dto.email && dto.email !== user.email) {
      const exists = await this.usersRepo.findOne({ where: { tenantId: user.tenantId, email: dto.email } });
      if (exists) throw new ConflictException('E-mail já está em uso');
      user.email = dto.email;
    }

    await this.usersRepo.save(user);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  private async generateTokens(user: User) {
    const payload = { sub: user.id, email: user.email, role: user.role, tenantId: user.tenantId };
    const accessToken = this.jwtService.sign(payload, { expiresIn: '20m' });

    const rawRefresh = crypto.randomBytes(40).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawRefresh).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.refreshTokensRepo.save(
      this.refreshTokensRepo.create({ userId: user.id, tokenHash, expiresAt }),
    );

    return {
      accessToken,
      refreshToken: rawRefresh,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }
}
