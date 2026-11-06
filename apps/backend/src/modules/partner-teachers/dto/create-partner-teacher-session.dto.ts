import { IsString, IsOptional, IsUUID, IsNumber, Min, IsDateString } from 'class-validator';

export class CreatePartnerTeacherSessionDto {
  @IsOptional() @IsUUID() subjectId?: string;
  @IsDateString() classDate: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsNumber() @Min(0) value?: number;
}
