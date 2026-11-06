import { Controller, Get, Post, Body, Param, Query, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { GuardianRequestsService } from './guardian-requests.service';
import { CreateGuardianRequestDto } from './dto/create-guardian-request.dto';
import { ReviewGuardianRequestDto } from './dto/review-guardian-request.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Guardian Requests')
@Controller('guardian-requests')
export class GuardianRequestsController {
  constructor(private readonly guardianRequestsService: GuardianRequestsService) {}

  @Get('students')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Buscar aluno por nome para auto-cadastro de responsável (público)' })
  @ApiQuery({ name: 'q', required: true })
  @ApiResponse({ status: 200, description: '[{ id, name }]' })
  searchStudents(@Request() req: any, @Query('q') q: string) {
    return this.guardianRequestsService.searchStudents(req.tenant.id, q);
  }

  @Post()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Responsável solicita auto-cadastro (fica pendente até aprovação do admin)' })
  @ApiResponse({ status: 201, description: 'Solicitação criada com status pending' })
  create(@Request() req: any, @Body() dto: CreateGuardianRequestDto) {
    return this.guardianRequestsService.create(req.tenant.id, dto);
  }

  @Get()
  @ApiBearerAuth()
  @Roles('tenant_admin')
  @ApiOperation({ summary: 'Listar solicitações de auto-cadastro de responsável' })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, description: 'Lista com nomes dos alunos reivindicados' })
  findAll(@Request() req: any, @Query('status') status?: string) {
    return this.guardianRequestsService.findAll(req.tenant.id, status);
  }

  @Post(':id/approve')
  @ApiBearerAuth()
  @Roles('tenant_admin')
  @ApiOperation({ summary: 'Aprovar solicitação — cria o usuário responsável e vincula aos alunos' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 201, description: '{ userId }' })
  approve(@Request() req: any, @Param('id') id: string) {
    return this.guardianRequestsService.approve(req.tenant.id, id, req.user.sub);
  }

  @Post(':id/reject')
  @ApiBearerAuth()
  @Roles('tenant_admin')
  @ApiOperation({ summary: 'Rejeitar solicitação de auto-cadastro' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 201 })
  reject(@Request() req: any, @Param('id') id: string, @Body() dto: ReviewGuardianRequestDto) {
    return this.guardianRequestsService.reject(req.tenant.id, id, req.user.sub, dto);
  }
}
