import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType } from '@prisma/client';
import { AnyPayload } from './notifications.types';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra un evento idempotente (si dedupKey ya existe, no crea duplicado).
   */
  async record(userId: string, type: NotificationType, dedupKey: string, payload: AnyPayload) {
    try {
      await this.prisma.notificationEvent.create({
        data: {
          userId,
          type,
          dedupKey,
          payload: payload as any,
        },
      });
      this.logger.log(`[NOTIF] recorded ${type} for user=${userId} key=${dedupKey}`);
    } catch (e: any) {
      // Si es unique violation (ya está), lo ignoramos
      if (e?.code === 'P2002') {
        this.logger.debug(`[NOTIF] dedup skip ${dedupKey}`);
        return;
      }
      throw e;
    }
  }

  /**
   * Marca evento como enviado (para que no se reprocese).
   */
  async markSent(id: string) {
    await this.prisma.notificationEvent.update({
      where: { id },
      data: { sentAt: new Date() },
    });
  }

  /**
   * Obtiene pendientes de envío (sin sentAt).
   */
  async getPending(limit = 50) {
    return this.prisma.notificationEvent.findMany({
      where: { sentAt: null },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }
}
