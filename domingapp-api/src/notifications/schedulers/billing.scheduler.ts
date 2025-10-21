import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications.service';
import { NotificationType } from '@prisma/client';

@Injectable()
export class BillingScheduler {
  private readonly logger = new Logger(BillingScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notif: NotificationsService,
  ) {}

  // Corre cada 10 minutos
@Cron(CronExpression.EVERY_10_MINUTES, { timeZone: 'America/Santiago' })
  async remindPaymentPending() {
    const now = new Date();

    // Tickets PENDING con hitos de recordatorio (15m, 1h, 24h)
    const tickets = await this.prisma.ticket.findMany({
      where: { status: 'PENDING' },
      select: { id: true, userId: true, createdAt: true },
    });

    for (const t of tickets) {
      const mins = (now.getTime() - new Date(t.createdAt).getTime()) / 60000;
      const milestones = [
        { key: `ticket:${t.id}:15m`, min: 15 },
        { key: `ticket:${t.id}:60m`, min: 60 },
        { key: `ticket:${t.id}:24h`, min: 24 * 60 },
      ];

      for (const m of milestones) {
        if (mins >= m.min) {
          await this.notif.record(
            t.userId,
            NotificationType.PAYMENT_PENDING_REMINDER,
            m.key,
            { ticketId: t.id, createdAt: t.createdAt.toISOString() },
          );
        }
      }
    }

    // (Opcional) Suscripciones PENDING similares (si las creas así)
    const subs = await this.prisma.subscription.findMany({
      where: { status: 'PENDING' },
      select: { id: true, userId: true, createdAt: true },
    });

    for (const s of subs) {
      const mins = (now.getTime() - new Date(s.createdAt).getTime()) / 60000;
      const milestones = [
        { key: `sub:${s.id}:15m`, min: 15 },
        { key: `sub:${s.id}:60m`, min: 60 },
        { key: `sub:${s.id}:24h`, min: 24 * 60 },
      ];

      for (const m of milestones) {
        if (mins >= m.min) {
          await this.notif.record(
            s.userId,
            NotificationType.PAYMENT_PENDING_REMINDER,
            m.key,
            { subscriptionId: s.id, createdAt: s.createdAt.toISOString() },
          );
        }
      }
    }
  }
}
