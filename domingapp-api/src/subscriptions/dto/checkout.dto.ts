import { IsInt, IsOptional, Min } from 'class-validator';

export class SubscriptionCheckoutDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  months?: number; // default 1 si no viene
}
