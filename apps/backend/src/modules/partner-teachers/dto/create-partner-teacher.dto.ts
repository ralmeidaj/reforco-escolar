import { IsString, IsOptional, IsEmail, IsNumber, Min, IsArray, IsUUID, MinLength, ArrayMinSize } from 'class-validator';

export class CreatePartnerTeacherDto {
  @IsString() @MinLength(1) name: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() notes?: string;
  @IsNumber() @Min(0) valuePerClass: number;
  @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) subjectIds: string[];
}
