import { IsString, IsOptional } from 'class-validator';

export class ReviewGuardianRequestDto {
  @IsOptional() @IsString() reason?: string;
}
