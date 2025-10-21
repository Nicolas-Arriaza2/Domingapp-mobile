import { Body, Controller, Headers, HttpCode, Post, Query } from '@nestjs/common';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class MPWebhookController {
  constructor(private readonly svc: WebhooksService) {}

  @Post('mercadopago')
  @HttpCode(201)
  async handle(
    @Headers() headers: Record<string, string>,
    @Query() query: any,
    @Body() body: any,
  ) {
    // 🔎 Traza dura para que SIEMPRE veas algo
    console.log('[MP_WEBHOOK][CONTROLLER] hit', {
      contentType: headers['content-type'],
      topic: body?.type || body?.action || query?.topic,
      query,
      // ojo: si el body es muy grande, imprimir solo un resumen
      bodyPreview: JSON.stringify(body)?.slice(0, 500),
    });

    await this.svc.handleMPWebhook(headers['x-signature'], body, query);
    return { ok: true };
  }
}
