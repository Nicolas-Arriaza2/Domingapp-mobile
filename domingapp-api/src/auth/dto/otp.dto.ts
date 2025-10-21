import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { normalizeCLPhone } from '../../common/phone.util';

export enum OtpChannel {
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
}

export class SendOtpDto {
  @IsEnum(OtpChannel)
  type: OtpChannel;

  @ValidateIf(o => o.type === OtpChannel.EMAIL)
  @IsEmail()
  email?: string;

  @ValidateIf(o => o.type === OtpChannel.PHONE)
  @Transform(({ value }) => normalizeCLPhone(value))
  @Matches(/^\+569\d{8}$/, {
    message: 'phone must be a valid phone number (e.g. +56912345678)',
  })
  phone?: string;
}

export class VerifyOtpDto {
  @IsEnum(OtpChannel)
  type: OtpChannel;

  @ValidateIf(o => o.type === OtpChannel.EMAIL)
  @IsEmail()
  email?: string;

  @ValidateIf(o => o.type === OtpChannel.PHONE)
  @Transform(({ value }) => normalizeCLPhone(value))
  @Matches(/^\+569\d{8}$/, {
    message: 'phone must be a valid phone number (e.g. +56912345678)',
  })
  phone?: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code: string;
}
