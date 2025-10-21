import { Injectable, Logger } from '@nestjs/common';
import { NotificationsService } from '../notifications.service';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TwilioSmsService } from './twilio-sms.service';

@Injectable()
export class SmsDispatcher {
  private readonly logger = new Logger(SmsDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notif: NotificationsService,
    private readonly twilio: TwilioSmsService,   // 👈 inyectamos Twilio
  ) {}

  // Corre cada minuto y despacha pendientes
  @Cron(CronExpression.EVERY_MINUTE, { timeZone: 'America/Santiago' })
  async pump() {
    // Tomamos un batch chico para evitar bursts
    const batch = await this.notif.getPending(25);
    for (const ev of batch) {
      const user = await this.prisma.user.findUnique({
        where: { id: ev.userId },
        select: { phone: true },
      });

      if (!user?.phone) {
        // Sin teléfono: marcamos como "enviado" para no quedar en loop
        await this.notif.markSent(ev.id);
        continue;
      }

      const text = this.composeSms(ev.type, ev.payload as any);

      // (Opcional) Silenciar nocturno 22:00–08:00
      // if (this.isQuietHours('America/Santiago')) { continue; }

      const sid = await this.twilio.send(user.phone, text);

      if (sid) {
        await this.notif.markSent(ev.id);
      } else {
        // fallo: NO marcamos sentAt -> reintenta en la próxima corrida
        this.logger.warn(`Reintentar SMS ev=${ev.id} user=${ev.userId}`);
      }
    }
  }

  private composeSms(type: NotificationType, payload: any): string {
    switch (type) {
      case 'LIKE_RECEIVED':
        return `¡Tienes un nuevo like! Abre Domingapp para verlo 🔥`;
      case 'PAYMENT_APPROVED':
        return payload.kind === 'ticket'
          ? `Pago aprobado: tu ticket está listo 🎟️`
          : `Pago aprobado: tu suscripción está activa ✅`;
      case 'PAYMENT_PENDING_REMINDER':
        return payload.ticketId
          ? `Tu pago de ticket sigue pendiente. Completa el proceso en Domingapp.`
          : `Tu pago de suscripción sigue pendiente. Puedes reintentarlo en Domingapp.`;
      case 'SUBSCRIPTION_EXPIRY_SOON':
        return `Tu suscripción vence en ${payload.daysLeft} día(s). ¡Renuévala para no perder acceso!`;
      case 'SUBSCRIPTION_EXPIRED':
        return `Tu suscripción ha vencido. Renuévala cuando quieras 🧡`;
      default:
        return `Tienes una novedad en Domingapp.`;
    }
  }

  // (Opcional)
  // private isQuietHours(tz: string): boolean {
  //   const now = new Date();
  //   const local = new Intl.DateTimeFormat('en-US', {
  //     timeZone: tz, hour: '2-digit', hour12: false,
  //   }).format(now);
  //   const h = Number(local);
  //   return h >= 22 || h < 8;
  // }
}
