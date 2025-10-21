// src/auth/auth.controller.ts
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt.guard';
import { PrismaService } from '../prisma/prisma.service';

// Básico
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

// Refresh / Logout
import { RefreshDto } from './dto/refresh.dto';

// Password reset
import { ForgotDto } from './dto/forgot.dto';
import { ResendDto } from './dto/resend.dto';
import { ResetDto } from './dto/reset.dto';

// Registro por canal + OTP
import { RegisterEmailDto } from './dto/register-email.dto';
import { RegisterPhoneDto } from './dto/register-phone.dto';
import { SendOtpDto, VerifyOtpDto } from './dto/otp.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  // ---------- Básico ----------
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: any) {
    const userId: string = req.user?.sub || req.user?.userId;
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
      },
    });
    // Devuelve null si no existe (no debería pasar con JWT válido)
    return u ?? { id: userId };
  }

  // ---------- Sesiones / Tokens ----------
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  logout(@Req() req: any, @Body() dto: RefreshDto) {
    return this.auth.logout(req.user.sub, dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout-all')
  logoutAll(@Req() req: any) {
    return this.auth.logoutAll(req.user.sub);
  }

  // ---------- Password Reset ----------
  @Post('password/forgot')
  forgot(@Body() dto: ForgotDto) {
    return this.auth.forgot(dto.email);
  }

  @Post('password/resend')
  resend(@Body() dto: ResendDto) {
    return this.auth.resend(dto.email);
  }

  @Post('password/reset')
  reset(@Body() dto: ResetDto) {
    return this.auth.reset(dto);
  }

  // ---------- Registro por canal ----------
  // OJO: rutas con guion para alinear con el front
  @Post('register-email')
  registerEmail(@Body() dto: RegisterEmailDto) {
    return this.auth.registerEmail(dto);
  }

  @Post('register-phone')
  registerPhone(@Body() dto: RegisterPhoneDto) {
    return this.auth.registerPhone(dto);
  }

  // ---------- OTP (confirmación/verificación) ----------
  @Post('otp/send')
  sendOtp(@Body() dto: SendOtpDto) {
    return this.auth.sendOtp(dto);
  }

  @Post('otp/verify')
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.auth.verifyOtp(dto);
  }
}
