import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

// Básico
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

// Password reset
import { ResetDto } from './dto/reset.dto';

// Registro por canal + OTP
import { RegisterEmailDto } from './dto/register-email.dto';
import { RegisterPhoneDto } from './dto/register-phone.dto';
import { SendOtpDto, VerifyOtpDto, OtpChannel } from './dto/otp.dto';

import { AnalyticsService } from '../analytics/analytics.service';
import { MailService } from '../mail/mail.service';
import { TwilioSmsService } from '../notifications/senders/twilio-sms.service'; // ← SMS

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private analytics: AnalyticsService,
    private mail: MailService,
    private cfg: ConfigService,
    private twilio: TwilioSmsService, // ← inyectamos Twilio
  ) {}

  // ========= Helpers =========
  private hash(data: string) {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private genCode() {
    // 6 dígitos
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  private async signAccess(userId: string, email: string, expiresIn = '15m') {
    return this.jwt.signAsync({ sub: userId, email }, { expiresIn });
  }

  private genRefreshRaw() {
    return crypto.randomBytes(48).toString('base64url');
  }

  private refreshExpiresAt(days = 30) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private async issueTokens(userId: string, email: string) {
    const accessToken = await this.signAccess(userId, email, '15m');
    const rawRefresh = this.genRefreshRaw();
    const tokenHash = this.hash(rawRefresh);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: this.refreshExpiresAt(30),
      },
    });

    return { accessToken, refreshToken: rawRefresh };
  }

  // ========= Auth básico =========
  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email.toLowerCase(),
          passwordHash,
          profile: { create: { name: dto.name || dto.email.split('@')[0] } },
        },
        select: { id: true, email: true },
      });

      await this.analytics.track('user_registered', user.id, { method: 'email' });

      const { accessToken, refreshToken } = await this.issueTokens(user.id, user.email!);
      return { accessToken, refreshToken, user };
    } catch (e: any) {
      if (e.code === 'P2002') throw new ConflictException('Email already registered');
      throw e;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: { id: true, email: true, passwordHash: true },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    const { accessToken, refreshToken } = await this.issueTokens(user.id, user.email!);
    return { accessToken, refreshToken, user: { id: user.id, email: user.email } };
  }

  // ========= Registro por canal (US-001) =========
  async registerEmail(dto: RegisterEmailDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email.toLowerCase(),
          passwordHash,
          profile: { create: { name: dto.name || dto.email.split('@')[0] } },
        },
        select: { id: true, email: true },
      });

      await this.createVerification(user.id, 'EMAIL', user.email!);

      await this.analytics.track('user_registered', user.id, { method: 'email' });

      const { accessToken, refreshToken } = await this.issueTokens(user.id, user.email!);
      return { accessToken, refreshToken, user, verify: { type: 'EMAIL', required: true } };
    } catch (e: any) {
      if (e.code === 'P2002') throw new ConflictException('Email already registered');
      throw e;
    }
  }

  async registerPhone(dto: RegisterPhoneDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.user.create({
        data: {
          phone: dto.phone,
          passwordHash,
          profile: { create: { name: dto.name || 'Usuario' } },
        },
        select: { id: true, phone: true },
      });

      await this.createVerification(user.id, 'PHONE', user.phone!);

      await this.analytics.track('user_registered', user.id, { method: 'phone' });

      const emailLike = user.phone!;
      const { accessToken, refreshToken } = await this.issueTokens(user.id, emailLike);
      return { accessToken, refreshToken, user, verify: { type: 'PHONE', required: true } };
    } catch (e: any) {
      if (e.code === 'P2002') throw new ConflictException('Phone already registered');
      throw e;
    }
  }

  // ========= OTP (send/verify) =========
  async sendOtp(dto: SendOtpDto) {
    const { type, email, phone } = dto;
    const user = await this.findUserByChannel(type, email, phone);

    await this.invalidatePendingCodes(user.id, type);

    const code = this.genCode();
    const codeHash = this.hash(code);
    const ttlMin = Number(this.cfg.get('OTP_TTL_MIN') || 10);
    const expiresAt = new Date(Date.now() + ttlMin * 60 * 1000);

    await this.prisma.verificationCode.create({
      data: {
        userId: user.id,
        type: type as any,
        destination: type === OtpChannel.EMAIL ? (email || user.email!) : (phone || user.phone!),
        codeHash,
        expiresAt,
      },
    });

    if (type === OtpChannel.EMAIL) {
      await this.mail.sendVerificationCode(email || user.email!, code, ttlMin);
    } else {
      const text = `Tu código de verificación es ${code}. Expira en ${ttlMin} minutos.`;
      await this.twilio.send(phone || user.phone!, text);
    }

    return { ok: true };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const { type, email, phone, code } = dto;
    const user = await this.findUserByChannel(type, email, phone);

    const vc = await this.prisma.verificationCode.findFirst({
      where: { userId: user.id, type: type as any, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!vc) throw new BadRequestException('Invalid or expired code');
    if (vc.attempts >= 5) throw new BadRequestException('Too many attempts');

    const ok = this.hash(code) === vc.codeHash;

    await this.prisma.verificationCode.update({
      where: { id: vc.id },
      data: { attempts: { increment: 1 }, consumedAt: ok ? new Date() : null },
    });

    if (!ok) throw new BadRequestException('Invalid or expired code');

    if (type === OtpChannel.EMAIL) {
      await this.prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    } else {
      await this.prisma.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } });
    }

    return { ok: true };
  }

  private async findUserByChannel(type: OtpChannel, email?: string, phone?: string) {
    if (type === OtpChannel.EMAIL) {
      if (!email) throw new BadRequestException('email required');
      const u = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
      if (!u) throw new NotFoundException('User not found');
      return u;
    } else {
      if (!phone) throw new BadRequestException('phone required');
      const u = await this.prisma.user.findUnique({ where: { phone } });
      if (!u) throw new NotFoundException('User not found');
      return u;
    }
  }

  private async invalidatePendingCodes(userId: string, type: OtpChannel) {
    await this.prisma.verificationCode.updateMany({
      where: { userId, type: type as any, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    });
  }

  private async createVerification(userId: string, type: 'EMAIL' | 'PHONE', destination: string) {
    const code = this.genCode();
    const codeHash = this.hash(code);
    const ttlMin = Number(this.cfg.get('OTP_TTL_MIN') || 10);
    const expiresAt = new Date(Date.now() + ttlMin * 60 * 1000);

    await this.prisma.verificationCode.create({
      data: { userId, type: type as any, destination, codeHash, expiresAt },
    });

    if (type === 'EMAIL') {
      await this.mail.sendVerificationCode(destination, code, ttlMin);
    } else {
      const text = `Tu código de verificación es ${code}. Expira en ${ttlMin} minutos.`;
      await this.twilio.send(destination, text);
    }
  }

  // ========= Refresh / Logout =========
  async refresh(refreshToken: string) {
    const tokenHash = this.hash(refreshToken);
    const rt = await this.prisma.refreshToken.findFirst({
      where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!rt) throw new UnauthorizedException('Invalid refresh');

    const newRaw = this.genRefreshRaw();
    const newHash = this.hash(newRaw);
    const expiresAt = this.refreshExpiresAt(30);

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({ where: { id: rt.id }, data: { revokedAt: new Date() } }),
      this.prisma.refreshToken.create({
        data: { userId: rt.userId, tokenHash: newHash, expiresAt, replacedById: rt.id },
      }),
    ]);

    const accessToken = await this.signAccess(rt.user.id, rt.user.email ?? 'no-email', '15m');
    return { accessToken, refreshToken: newRaw };
  }

  async logout(userId: string, refreshToken: string) {
    const tokenHash = this.hash(refreshToken);
    const rt = await this.prisma.refreshToken.findFirst({ where: { userId, tokenHash, revokedAt: null } });
    if (!rt) return { ok: true };
    await this.prisma.refreshToken.update({ where: { id: rt.id }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async logoutAll(userId: string) {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  // ========= Password Reset =========
  async forgot(rawEmail: string) {
    const email = rawEmail.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });

    if (!user) return { ok: true };

    await this.prisma.passwordReset.updateMany({
      where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    });

    const code = this.genCode();
    const codeHash = this.hash(code);
    const ttlMin = Number(this.cfg.get('RESET_TOKEN_TTL_MIN') || 10);
    const expiresAt = new Date(Date.now() + ttlMin * 60 * 1000);

    await this.prisma.passwordReset.create({
      data: { userId: user.id, codeHash, expiresAt },
      select: { id: true },
    });

    await this.mail.sendPasswordResetCode(email, code, ttlMin);

    return { ok: true };
  }

  async resend(rawEmail: string) {
    return this.forgot(rawEmail);
  }

  async reset(dto: ResetDto) {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException('User not found');

    const pr = await this.prisma.passwordReset.findFirst({
      where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!pr) throw new BadRequestException('Invalid or expired code');

    if (pr.attempts >= 5) throw new BadRequestException('Too many attempts');

    const ok = this.hash(dto.code) === pr.codeHash;
    await this.prisma.passwordReset.update({
      where: { id: pr.id },
      data: { attempts: { increment: 1 }, consumedAt: ok ? new Date() : null },
    });
    if (!ok) throw new BadRequestException('Invalid or expired code');

    const hash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: hash } });

    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { ok: true };
  }
}
