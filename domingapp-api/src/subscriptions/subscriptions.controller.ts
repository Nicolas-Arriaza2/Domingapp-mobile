import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { UserId } from '../users/user-id.decorator';
import { SubscriptionCheckoutDto } from './dto/checkout.dto';

@UseGuards(JwtAuthGuard)
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly svc: SubscriptionsService) {}

  // US-030: Checkout de suscripción
  @Post('checkout')
  async checkout(@UserId() userId: string, @Body() dto: SubscriptionCheckoutDto) {
    const months = dto.months ?? 1;
    return this.svc.createCheckout(userId, months);
  }

  // US-032: Mis suscripciones
  @Get('me')
  async mySubscriptions(@UserId() userId: string) {
    return this.svc.listMine(userId);
  }
}
