import { Body, Controller, Post } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { TwilioSmsService } from './senders/twilio-sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType } from '@prisma/client';

@Controller('dev/notifications')
export class NotificationsController {
  constructor(
    private readonly notif: NotificationsService,
    private readonly twilio: TwilioSmsService,
    private readonly prisma: PrismaService,
  ) {}

  // Genera un NotificationEvent para probar el dispatcher (cron)
  @Post('test-sms')
  async testEvent(
    @Body()
    body: { userId: string; type?: NotificationType; payload?: any },
  ) {
    const type = body.type ?? 'SUBSCRIPTION_EXPIRED';
    const payload = body.payload ?? {}; // 👈 evita propiedad desconocida
    await this.notif.record(body.userId, type, `dev:${type}:${Date.now()}`, payload);
    return { ok: true, queued: true, type, payload };
  }

  // Envía SMS inmediato via Twilio (sin crear evento)
  @Post('send-sms')
  async sendNow(@Body() body: { userId?: string; to?: string; message?: string }) {
    let to = body.to;
    if (!to && body.userId) {
      const u = await this.prisma.user.findUnique({
        where: { id: body.userId },
        select: { phone: true },
      });
      to = u?.phone || undefined;
    }
    if (!to) return { ok: false, error: 'to o userId requerido' };

    const msg = body.message ?? 'Mensaje de prueba Domingapp 🔔';
    const sid = await this.twilio.send(to, msg);
    return { ok: !!sid, sid: sid ?? null };
  }
}
