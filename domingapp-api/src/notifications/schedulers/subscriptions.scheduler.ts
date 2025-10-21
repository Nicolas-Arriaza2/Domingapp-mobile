import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications.service';
import { NotificationType } from '@prisma/client';

@Injectable()
export class SubscriptionsScheduler {
  private readonly logger = new Logger(SubscriptionsScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notif: NotificationsService,
  ) {}

  /**
   * Recordatorios T-7 y T-1 + expiración -> EXPIRED.
   * Para pruebas lo dejamos EVERY_MINUTE. En prod usa: EVERY_DAY_AT_9AM
   */
@Cron(CronExpression.EVERY_DAY_AT_9AM, { timeZone: 'America/Santiago' })
  async handleRenewalReminders() {
    try {
      const now = new Date();
      const dayMs = 24 * 60 * 60 * 1000;

      // 1) Activas que vencen pronto (T-7 y T-1)
      const soon = await this.prisma.subscription.findMany({
        where: { status: 'ACTIVE', endsAt: { not: null } },
        select: { id: true, userId: true, endsAt: true },
      });

      for (const s of soon) {
        const endsAt = s.endsAt!;
        const diffDays = Math.ceil((endsAt.getTime() - now.getTime()) / dayMs);

        if (diffDays === 7 || diffDays === 1) {
          await this.notif.record(
            s.userId,
            NotificationType.SUBSCRIPTION_EXPIRY_SOON,
            `sub:expirySoon:${s.id}:${diffDays}`, // idempotencia
            { subscriptionId: s.id, endsAt: endsAt.toISOString(), daysLeft: diffDays },
          );
          this.logger.log(
            `[SUBS] expiry soon (${diffDays}d) sub=${s.id} user=${s.userId}`,
          );
        }
      }

      // 2) Ya vencidas (sin renovar) -> marcar EXPIRED + notificar
      const expired = await this.prisma.subscription.findMany({
        where: { status: 'ACTIVE', endsAt: { lte: now } },
        select: { id: true, userId: true, endsAt: true },
      });

      for (const s of expired) {
        // Notificación (idempotente por dedupKey)
        await this.notif.record(
          s.userId,
          NotificationType.SUBSCRIPTION_EXPIRED,
          `sub:expired:${s.id}`,
          { subscriptionId: s.id, endedAt: s.endsAt!.toISOString() },
        );

        // Cambio de estado a EXPIRED (solo si sigue ACTIVE)
        await this.prisma.subscription.update({
          where: { id: s.id },
          data: { status: 'EXPIRED' },
        });

        this.logger.log(
          `[SUBS] expired -> EXPIRED sub=${s.id} user=${s.userId} endedAt=${s.endsAt?.toISOString()}`,
        );
      }
    } catch (err) {
      this.logger.error(`[SUBS] scheduler error: ${(err as Error).message}`);
    }
  }
}
