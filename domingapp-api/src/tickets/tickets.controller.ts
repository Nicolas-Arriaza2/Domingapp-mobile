import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { TicketCheckoutDto } from './dto/ticket-checkout.dto';
import { UserId } from '../users/user-id.decorator';

@UseGuards(JwtAuthGuard)
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  // POST /tickets/checkout  { activityId }
  @Post('checkout')
  checkout(@UserId() me: string, @Body() dto: TicketCheckoutDto) {
    return this.tickets.checkout(me, dto);
  }

  // POST /tickets/:id/confirm
  @Post(':id/confirm')
  confirm(@UserId() me: string, @Param('id') id: string) {
    return this.tickets.confirm(me, id);
  }

  // GET /tickets/me
  @Get('me')
  listMine(@UserId() me: string) {
    return this.tickets.listMine(me);
  }
}
