import { IsEmail, IsEnum, IsInt, IsISO8601, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateUserDirectDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  name: string;

  @ApiPropertyOptional({ description: 'Obrigatório para todos os roles, exceto aluno — se o aluno não tiver e-mail, deixe em branco e um login interno será gerado' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ enum: ['student', 'teacher', 'guardian'] })
  @IsEnum(['student', 'teacher', 'guardian'])
  role: 'student' | 'teacher' | 'guardian';

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiPropertyOptional({ example: '2012-05-20' })
  @IsOptional()
  @IsISO8601({ strict: true })
  birthDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Observação (uso principal: aluno — onde precisa melhorar)' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Dia fixo do mês em que o responsável costuma pagar', minimum: 1, maximum: 31 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  paymentDay?: number;
}
