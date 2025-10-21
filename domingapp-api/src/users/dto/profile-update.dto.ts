import { IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export enum Gender {
  M = 'M',
  F = 'F',
  O = 'O',
}

export class ProfileUpdateDto {
  @IsString()
  @MaxLength(60)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  bio?: string;

  @IsOptional()
  @IsDateString()
  birthdate?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;
}
