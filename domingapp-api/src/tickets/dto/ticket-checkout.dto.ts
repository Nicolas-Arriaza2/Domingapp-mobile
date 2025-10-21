import { IsString } from 'class-validator';

export class TicketCheckoutDto {
  @IsString()
  activityId: string;
}
