import { IsString, IsOptional, IsUrl, IsInt, Min, MinLength } from 'class-validator';

export class CreateOnboardingVideoDto {
  @IsString() @MinLength(1) title: string;
  @IsOptional() @IsString() description?: string;
  @IsUrl() videoUrl: string;
  @IsOptional() @IsInt() @Min(0) displayOrder?: number;
}
