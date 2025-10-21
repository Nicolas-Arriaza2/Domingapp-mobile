import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsService } from './notifications.service';
import { BillingScheduler } from './schedulers/billing.scheduler';
import { SubscriptionsScheduler } from './schedulers/subscriptions.scheduler';
import { SmsDispatcher } from './senders/sms.dispatcher';
import { TwilioSmsService } from './senders/twilio-sms.service';
import { NotificationsController } from './notifications.controller';

@Module({
  imports: [PrismaModule],
  controllers: [NotificationsController],     // 👈 agrega el controller
  providers: [
    NotificationsService,
    BillingScheduler,
    SubscriptionsScheduler,
    SmsDispatcher,
    TwilioSmsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
