import { ArrayMaxSize, ArrayMinSize, IsArray, IsString } from 'class-validator';
export class PhotosReorderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  ids: string[]; // photoIds en el orden deseado
}
