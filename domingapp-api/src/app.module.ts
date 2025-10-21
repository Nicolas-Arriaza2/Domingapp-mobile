import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PrismaModule } from './prisma/prisma.module';
import { AnalyticsModule } from './analytics/analytics.module'; // @Global()
import { AuthModule } from './auth/auth.module';
import { PeopleModule } from './people/people.module';
import { NotificationsModule } from './notifications/notifications.module';
import { MeModule } from './me/me.module';
import { ActivitiesModule } from './activities/activities.module';
import { UsersModule } from './users/users.module';
import { TicketsModule } from './tickets/tickets.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { WebhooksModule } from './webhooks/webhooks.module';


@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AnalyticsModule,
    AuthModule,
    UsersModule, // 👈 Debe estar aquí
    PeopleModule,
    NotificationsModule,
    MeModule,
    ActivitiesModule, // 👈 se agrega aquí
    TicketsModule,
    SubscriptionsModule,
    WebhooksModule,
  ],
})
export class AppModule {}
