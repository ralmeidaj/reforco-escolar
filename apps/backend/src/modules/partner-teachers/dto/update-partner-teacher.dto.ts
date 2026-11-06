import { IsString, IsOptional, IsEmail, IsNumber, IsBoolean, Min, IsArray, IsUUID, MinLength, ArrayMinSize } from 'class-validator';

export class UpdatePartnerTeacherDto {
  @IsOptional() @IsString() @MinLength(1) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsNumber() @Min(0) valuePerClass?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) subjectIds?: string[];
}
