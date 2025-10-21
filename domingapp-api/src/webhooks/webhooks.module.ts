import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsModule } from '../payments/payments.module';
import { NotificationsModule } from '../notifications/notifications.module';

import { WebhooksService } from './webhooks.service';
import { MPWebhookController } from './mp.webhook.controller';

@Module({
  imports: [
    PrismaModule,
    PaymentsModule,       // expone MpService
    NotificationsModule,  // 👈 necesario para inyectar NotificationsService
  ],
  controllers: [MPWebhookController],
  providers: [WebhooksService],
  exports: [WebhooksService],
})
export class WebhooksModule {}
