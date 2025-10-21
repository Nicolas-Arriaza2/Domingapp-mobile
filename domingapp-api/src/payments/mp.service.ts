import { Injectable } from '@nestjs/common';
import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';

type CreatePrefParams = {
  title: string;
  quantity: number;
  unit_price: number;
  metadata: Record<string, any>;
  itemId?: string; // <- id requerido por el tipo Items del SDK
  back_urls?: { success?: string; pending?: string; failure?: string };
};

@Injectable()
export class MpService {
  private readonly preference: Preference;
  private readonly payment: Payment;
  private readonly baseUrl: string;

  constructor() {
    const accessToken = process.env.MP_ACCESS_TOKEN!;
    if (!accessToken) {
      throw new Error('MP_ACCESS_TOKEN is required');
    }
    const client = new MercadoPagoConfig({
      accessToken,
      options: { timeout: 8000 },
    });

    this.preference = new Preference(client);
    this.payment = new Payment(client);
    this.baseUrl = process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000';
  }

  /**
   * Crea preferencia (Checkout Pro) y devuelve { id, init_point }
   */
  async createPreference(params: CreatePrefParams) {
    const itemId =
      params.itemId ??
      // fallback determinístico según metadata.kind
      (params.metadata?.kind && params.metadata?.ticketId
        ? `ticket:${params.metadata.ticketId}`
        : params.metadata?.kind && params.metadata?.subscriptionId
        ? `subscription:${params.metadata.subscriptionId}`
        : `item:${Date.now()}`);

    const body = {
      items: [
        {
          id: String(itemId),                 // <- requerido por los tipos del SDK
          title: params.title,
          quantity: params.quantity,
          unit_price: params.unit_price,
          currency_id: 'CLP',
        },
      ],
      metadata: params.metadata,
      back_urls: params.back_urls ?? {
        success: `${this.baseUrl}/payments/return?status=success`,
        pending: `${this.baseUrl}/payments/return?status=pending`,
        failure: `${this.baseUrl}/payments/return?status=failure`,
      },
      auto_return: 'approved' as const,
      notification_url: `${this.baseUrl}/webhooks/mercadopago`,
    };

    // El tipo del SDK exige Items con id obligatorio; ya cumplimos arriba.
    const res = await this.preference.create({ body });
    return {
      id: res.id!,
      init_point: (res.init_point ?? res.sandbox_init_point)!,
    };
  }

  /**
   * Obtiene el pago por id desde MP (source of truth del estado)
   */
  async getPayment(paymentId: string | number) {
    const id = typeof paymentId === 'string' ? Number(paymentId) : paymentId;
    return this.payment.get({ id });
  }
}
