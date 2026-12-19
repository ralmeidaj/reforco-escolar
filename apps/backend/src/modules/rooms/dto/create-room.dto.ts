import { IsString, IsInt, IsOptional, IsUUID, IsArray, Min, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRoomDto {
  @ApiProperty({ example: 'Sala 01' })
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;

  @ApiPropertyOptional({ description: 'Turmas vinculadas a esta sala (sala fica exclusiva dessas turmas no check-in)', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  groupIds?: string[];

  @ApiPropertyOptional({ description: 'Professor alocado nesta sala' })
  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @ApiPropertyOptional({ description: 'Disciplina desta sala' })
  @IsOptional()
  @IsUUID()
  subjectId?: string;
}
