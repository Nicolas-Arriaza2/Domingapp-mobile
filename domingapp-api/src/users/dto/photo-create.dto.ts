import { IsInt, IsOptional, IsUrl, Max, Min } from 'class-validator';

export class PhotoCreateDto {
  @IsUrl({ require_tld: false }) // permite localhost/CDN internos si hace falta
  url: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2) // 0..2 (máximo 3 fotos)
  sortOrder?: number;
}
