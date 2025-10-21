import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MpService } from '../payments/mp.service';
import { SubscriptionStatus } from '@prisma/client';

@Injectable()
export class SubscriptionsService {
  // Precio por mes (puedes sobreescribir con SUBSCRIPTION_PRICE_CLP en .env)
  private readonly PRICE_CLP = Number(process.env.SUBSCRIPTION_PRICE_CLP ?? 7990);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mp: MpService,
  ) {}

  /**
   * Crea una preferencia de pago en Mercado Pago para suscribirse
   * @param userId  usuario autenticado
   * @param months  cantidad de meses (default 1)
   * @returns { init_point, subscriptionId }
   */
  async createCheckout(userId: string, months = 1) {
    const safeMonths = !months || months < 1 ? 1 : Math.floor(months);

    // 1) Crear registro de suscripción PENDING
    const sub = await this.prisma.subscription.create({
      data: { userId, status: SubscriptionStatus.PENDING },
      select: { id: true },
    });

    // 2) Crear preferencia real en MP (Checkout Pro)
    const pref = await this.mp.createPreference({
      title: `Suscripción Comunidad x${safeMonths} mes(es)`,
      quantity: 1,
      unit_price: this.PRICE_CLP * safeMonths,
      itemId: `subscription:${sub.id}`, // requerido por los tipos del SDK
      metadata: {
        kind: 'subscription',
        subscriptionId: sub.id,
        userId,
        months: safeMonths,
      },
    });

    // 3) Guardar referencia de la preferencia en la suscripción
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { provider: 'MP', providerRef: pref.id },
    });

    return { init_point: pref.init_point, subscriptionId: sub.id };
  }

  /**
   * Lista todas las suscripciones del usuario (para /subscriptions/me)
   */
  async listMine(userId: string) {
    const items = await this.prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        startedAt: true,
        endsAt: true,
        provider: true,
        providerRef: true,
        createdAt: true,
      },
    });
    return { items };
  }

  /**
   * (Opcional) Estado resumido de la suscripción activa
   */
  async getCurrentStatus(userId: string) {
    const current = await this.prisma.subscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      orderBy: { startedAt: 'desc' },
      select: { id: true, status: true, startedAt: true, endsAt: true },
    });
    return { current };
  }
}
