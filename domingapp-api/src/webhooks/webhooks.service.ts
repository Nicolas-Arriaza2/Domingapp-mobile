import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MpService } from '../payments/mp.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '@prisma/client';
import { AnalyticsService } from '../analytics/analytics.service';

// Helper: GET JSON con auth de MP (para merchant_order.resource)
async function getJson(url: string, bearer: string) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${bearer}` } });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.json();
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);
  private readonly accessToken = process.env.MP_ACCESS_TOKEN ?? '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly mp: MpService,
    private readonly notif: NotificationsService,
    private readonly analytics: AnalyticsService,
  ) {}

  /**
   * Handler de Mercado Pago Webhooks
   * Soporta:
   *  - payment v2: body = { type:'payment', data:{ id } }
   *  - merchant_order: query.topic='merchant_order' y/o body.resource con URL de la orden.
   */
  async handleMPWebhook(signature: string | undefined, body: any, query?: any) {
    try {
      const type = body?.type || body?.action || query?.topic || 'unknown';
      this.logger.log(`[MP_WEBHOOK][SERVICE] start type=${type}`);

      let paymentId: string | number | undefined =
        body?.data?.id || body?.data?.payment?.id || body?.id;

      // Si nos llegó merchant_order, vamos a buscar el payment id
      const isMerchantOrder =
        type === 'merchant_order' ||
        (typeof body?.resource === 'string' && body.resource.includes('merchant_orders'));

      if (!paymentId && isMerchantOrder) {
        const url =
          body?.resource ||
          (query?.id ? `https://api.mercadolibre.com/merchant_orders/${query.id}` : undefined);

        if (!url) {
          this.logger.warn('[MP_WEBHOOK] merchant_order sin URL/ID de orden', { query, body });
          return; // MP reintenta
        }

        if (!this.accessToken) {
          this.logger.error('[MP_WEBHOOK] MP_ACCESS_TOKEN ausente para leer merchant_order');
          return; // evita 500
        }

        try {
          const mo = await getJson(url, this.accessToken);
          // Busca un pago aprobado primero; sino, cualquiera
          const approved = mo?.payments?.find((p: any) => p.status === 'approved');
          paymentId = approved?.id ?? mo?.payments?.[0]?.id;

          if (!paymentId) {
            this.logger.warn(`[MP_WEBHOOK] merchant_order sin payments todavía: ${url}`);
            return; // MP reintenta más tarde
          }
        } catch (err) {
          this.logger.error(`[MP_WEBHOOK] Error leyendo merchant_order: ${(err as Error).message}`);
          return; // evita 500 para permitir reintento
        }
      }

      if (!paymentId) {
        this.logger.warn('[MP_WEBHOOK] Sin paymentId utilizable', {
          type,
          bodyPreview: JSON.stringify(body).slice(0, 400),
          query,
        });
        return; // MP reintenta
      }

      // Source of truth: consultamos el pago en MP
      const payment = await this.mp.getPayment(paymentId);
      const p = (payment as any)?.result ?? payment;

      const status: string = p.status;
      const metadata: any = p.metadata ?? {};
      const amount: number = Math.round((p.transaction_amount ?? 0) as number);
      const currency: string = p.currency_id ?? 'CLP';

      // Persistimos/actualizamos el Payment (idempotente)
      await this.prisma.payment.upsert({
        where: { providerId: String(paymentId) },
        create: {
          provider: 'MP',
          providerId: String(paymentId),
          status,
          amount,
          currency,
          raw: body, // guardamos payload recibido
          ticketId: metadata.ticketId ?? null,
          subscriptionId: metadata.subscriptionId ?? null,
        },
        update: {
          status,
          amount,
          raw: body,
        },
      });

      // Side-effects según metadata.kind
      const kind = metadata.kind as 'ticket' | 'subscription' | undefined;

      // Utilidad para rastrear analytics con userId si lo tenemos
      const trackPayment = async (event: 'payment_succeeded' | 'payment_failed', opts: any) => {
        await this.analytics.track(event, opts.userId ?? null, {
          provider: 'MP',
          paymentId: String(paymentId),
          status,
          amount,
          currency,
          ...opts,
        });
      };

      if (kind === 'ticket' && metadata.ticketId) {
        // Si está aprobado, marcamos ticket
        if (status === 'approved') {
          await this.prisma.ticket.updateMany({
            where: { id: metadata.ticketId },
            data: { status: 'PAID' },
          });
          this.logger.log(`[MP_WEBHOOK] Ticket ${metadata.ticketId} -> PAID`);
        }

        const ticket = await this.prisma.ticket.findUnique({
          where: { id: metadata.ticketId },
          select: { userId: true },
        });

        if (ticket) {
          if (status === 'approved') {
            // 🔔 Notificación + analytics
            await this.notif.record(
              ticket.userId,
              NotificationType.PAYMENT_APPROVED,
              `pay:${paymentId}`,
              { paymentId: String(paymentId), kind: 'ticket', refId: metadata.ticketId },
            );
            await trackPayment('payment_succeeded', {
              userId: ticket.userId,
              kind: 'ticket',
              ticketId: metadata.ticketId,
            });
          } else if (['rejected', 'cancelled', 'refunded', 'charged_back', 'in_mediation'].includes(status)) {
            await trackPayment('payment_failed', {
              userId: ticket.userId,
              kind: 'ticket',
              ticketId: metadata.ticketId,
            });
          }
        }
      }

      if (kind === 'subscription' && metadata.subscriptionId) {
        const now = new Date();
        const months = Number(metadata.months ?? 1) || 1;

        const current = await this.prisma.subscription.findUnique({
          where: { id: metadata.subscriptionId },
          select: { userId: true, startedAt: true, endsAt: true },
        });

        if (status === 'approved') {
          const base = current?.endsAt && current.endsAt > now ? current.endsAt : now;
          const newEnds = new Date(base);
          newEnds.setMonth(newEnds.getMonth() + months);

          await this.prisma.subscription.update({
            where: { id: metadata.subscriptionId },
            data: {
              status: 'ACTIVE',
              startedAt: current?.startedAt ?? now,
              endsAt: newEnds,
            },
          });
          this.logger.log(
            `[MP_WEBHOOK] Subscription ${metadata.subscriptionId} -> ACTIVE (+${months}m, ends=${newEnds.toISOString()})`,
          );

          if (current?.userId) {
            await this.notif.record(
              current.userId,
              NotificationType.PAYMENT_APPROVED,
              `pay:${paymentId}`,
              { paymentId: String(paymentId), kind: 'subscription', refId: metadata.subscriptionId },
            );
            await trackPayment('payment_succeeded', {
              userId: current.userId,
              kind: 'subscription',
              subscriptionId: metadata.subscriptionId,
              months,
            });
          }
        } else if (['rejected', 'cancelled', 'refunded', 'charged_back', 'in_mediation'].includes(status)) {
          if (current?.userId) {
            await trackPayment('payment_failed', {
              userId: current.userId,
              kind: 'subscription',
              subscriptionId: metadata.subscriptionId,
              months,
            });
          }
        }
      }

      this.logger.log(`[MP_WEBHOOK] processed: payment ${paymentId} (status=${status})`);
    } catch (err) {
      // Importante: no tirar 500 al cliente de MP; deja que reintente
      this.logger.error(`[MP_WEBHOOK] error: ${(err as Error).message}`);
      // Silencioso: devolvemos 201 en controller igual; MP reintentará si corresponde
    }
  }
}
