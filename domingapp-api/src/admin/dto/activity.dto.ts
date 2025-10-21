import { IsEnum, IsISO8601, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { ActivityType, PriceType } from '@prisma/client';

export class CreateActivityDto {
  @IsEnum(ActivityType) type: ActivityType;

  @IsString() @IsNotEmpty() title: string;

  @IsString() @IsNotEmpty() description: string;

  @IsISO8601() startAt: string; // ISO string

  @IsISO8601() endAt: string;   // ISO string

  @IsString() @IsNotEmpty() location: string;

  @IsEnum(PriceType) priceType: PriceType;

  @IsOptional() @IsInt() @Min(0) priceAmount?: number | null;

  @IsOptional() @IsInt() @Min(0) capacity?: number | null;
}

export class UpdateActivityDto {
  @IsOptional() @IsEnum(ActivityType) type?: ActivityType;
  @IsOptional() @IsString() @IsNotEmpty() title?: string;
  @IsOptional() @IsString() @IsNotEmpty() description?: string;
  @IsOptional() @IsISO8601() startAt?: string;
  @IsOptional() @IsISO8601() endAt?: string;
  @IsOptional() @IsString() @IsNotEmpty() location?: string;
  @IsOptional() @IsEnum(PriceType) priceType?: PriceType;
  @IsOptional() @IsInt() @Min(0) priceAmount?: number | null;
  @IsOptional() @IsInt() @Min(0) capacity?: number | null;
}
