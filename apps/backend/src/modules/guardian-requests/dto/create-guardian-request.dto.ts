import { IsString, IsEmail, MinLength, IsArray, ArrayMinSize, IsUUID } from 'class-validator';

export class CreateGuardianRequestDto {
  @IsString() @MinLength(1) name: string;
  @IsEmail() email: string;
  @IsString() @MinLength(6) password: string;
  @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) studentIds: string[];
}
