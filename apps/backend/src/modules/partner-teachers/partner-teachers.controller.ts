import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Request, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { PartnerTeachersService } from './partner-teachers.service';
import { CreatePartnerTeacherDto } from './dto/create-partner-teacher.dto';
import { UpdatePartnerTeacherDto } from './dto/update-partner-teacher.dto';
import { CreatePartnerTeacherSessionDto } from './dto/create-partner-teacher-session.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Partner Teachers')
@ApiBearerAuth()
@Roles('tenant_admin')
@Controller('partner-teachers')
export class PartnerTeachersController {
  constructor(private readonly partnerTeachersService: PartnerTeachersService) {}

  @Post()
  @ApiOperation({ summary: 'Cadastrar professor parceiro (diretório, sem login)' })
  @ApiResponse({ status: 201, description: 'Professor parceiro criado' })
  create(@Request() req: any, @Body() dto: CreatePartnerTeacherDto) {
    return this.partnerTeachersService.create(req.tenant.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar professores parceiros' })
  @ApiResponse({ status: 200, description: 'Lista com disciplinas populadas' })
  findAll(@Request() req: any) {
    return this.partnerTeachersService.findAll(req.tenant.id);
  }

  @Get('report')
  @ApiOperation({ summary: 'Relatório mensal de repasse por professor parceiro' })
  @ApiQuery({ name: 'year', required: true })
  @ApiQuery({ name: 'month', required: true })
  @ApiResponse({ status: 200, description: 'Agregado por parceiro: nº de aulas e valor total do mês' })
  getReport(@Request() req: any, @Query('year') year: string, @Query('month') month: string) {
    return this.partnerTeachersService.getMonthlyReport(req.tenant.id, Number(year), Number(month));
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Remover lançamento de aula (corrigir erro de digitação)' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeSession(@Request() req: any, @Param('id') id: string) {
    await this.partnerTeachersService.removeSession(req.tenant.id, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe de um professor parceiro' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 200 })
  findOne(@Request() req: any, @Param('id') id: string) {
    return this.partnerTeachersService.findOne(req.tenant.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar professor parceiro' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 200 })
  update(@Request() req: any, @Param('id') id: string, @Body() dto: UpdatePartnerTeacherDto) {
    return this.partnerTeachersService.update(req.tenant.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Desativar professor parceiro (soft — preserva histórico de repasse)' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Request() req: any, @Param('id') id: string) {
    await this.partnerTeachersService.remove(req.tenant.id, id);
  }

  @Post(':id/sessions')
  @ApiOperation({ summary: 'Lançar uma aula dada pelo professor parceiro' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 201, description: 'Lançamento criado, com snapshot do valor por aula' })
  registerSession(@Request() req: any, @Param('id') id: string, @Body() dto: CreatePartnerTeacherSessionDto) {
    return this.partnerTeachersService.registerSession(req.tenant.id, id, req.user.sub, dto);
  }

  @Get(':id/sessions')
  @ApiOperation({ summary: 'Listar lançamentos de aula de um professor parceiro' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiQuery({ name: 'year', required: false })
  @ApiQuery({ name: 'month', required: false })
  @ApiResponse({ status: 200 })
  findSessions(@Request() req: any, @Param('id') id: string, @Query('year') year?: string, @Query('month') month?: string) {
    return this.partnerTeachersService.findSessions(req.tenant.id, id, year ? Number(year) : undefined, month ? Number(month) : undefined);
  }
}
