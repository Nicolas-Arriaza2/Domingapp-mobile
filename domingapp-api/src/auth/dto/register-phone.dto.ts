// src/auth/dto/register-phone.dto.ts
import { Transform } from 'class-transformer';
import { IsString, MinLength, Matches } from 'class-validator';
import { normalizeCLPhone } from '../../common/phone.util';

export class RegisterPhoneDto {
  @IsString()
  name: string;

  @Transform(({ value }) => normalizeCLPhone(value))
  @Matches(/^\+569\d{8}$/, {
    message: 'phone must be a valid phone number (e.g. +56912345678)',
  })
  phone: string;

  @IsString()
  @MinLength(6)
  password: string;
}
