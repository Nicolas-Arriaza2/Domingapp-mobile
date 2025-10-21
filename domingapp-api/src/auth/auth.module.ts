import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

import { PrismaModule } from '../prisma/prisma.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { MailModule } from '../mail/mail.module';
import { TwilioSmsService } from '../notifications/senders/twilio-sms.service';

@Module({
  imports: [
    // Config global para leer JWT_SECRET / JWT_EXPIRES, etc.
    ConfigModule,
    // Prisma para inyectar PrismaService en AuthService
    PrismaModule,
    // Analytics (global), lo importamos explícitamente para garantizar su registro
    AnalyticsModule,
    // Mails (para OTP / password reset, etc.)
    MailModule,
    // JWT asíncrono con configuración desde variables
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.get<string>('JWT_SECRET') || 'change_me',
        signOptions: { expiresIn: cfg.get<string>('JWT_EXPIRES') || '7d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    // Proveedor de SMS (si tu AuthService lo inyecta)
    TwilioSmsService,
  ],
  exports: [AuthService],
})
export class AuthModule {}
