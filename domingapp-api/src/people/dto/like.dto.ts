import { IsEnum, IsString } from 'class-validator';

export enum LikeValueDto {
  LIKE = 'like',
  DISLIKE = 'dislike',
}

export class LikeDto {
  @IsString()
  toUserId!: string;

  @IsEnum(LikeValueDto)
  value!: LikeValueDto;
}
