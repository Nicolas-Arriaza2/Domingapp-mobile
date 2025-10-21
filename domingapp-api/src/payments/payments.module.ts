import { Module } from '@nestjs/common';
import { MpService } from './mp.service';

@Module({
  providers: [MpService],
  exports: [MpService], // <-- exporta el servicio para otros módulos
})
export class PaymentsModule {}
