import { Module } from '@nestjs/common';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsModule } from '../payments/payments.module'; // <-- importa

@Module({
  imports: [PrismaModule, PaymentsModule], // <-- agrega aquí
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}
