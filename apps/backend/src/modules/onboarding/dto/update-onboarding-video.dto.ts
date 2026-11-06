import { IsString, IsOptional, IsUrl, IsInt, IsBoolean, Min, MinLength } from 'class-validator';

export class UpdateOnboardingVideoDto {
  @IsOptional() @IsString() @MinLength(1) title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUrl() videoUrl?: string;
  @IsOptional() @IsInt() @Min(0) displayOrder?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
