import { IsUUID, IsInt, Min, Max, IsString, MinLength } from 'class-validator';

export class CreateAnnualReportDto {
  @IsUUID() studentId: string;
  @IsInt() @Min(2000) @Max(2100) year: number;
  @IsString() @MinLength(10) content: string;
}
