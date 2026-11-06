import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { OnboardingService } from './onboarding.service';
import { CreateOnboardingVideoDto } from './dto/create-onboarding-video.dto';
import { UpdateOnboardingVideoDto } from './dto/update-onboarding-video.dto';
import { SuperAdminAuthGuard } from '../super-admin/super-admin-auth.guard';

@ApiTags('Super Admin - Onboarding')
@ApiBearerAuth()
@UseGuards(SuperAdminAuthGuard)
@Controller('super-admin/onboarding-videos')
export class SuperAdminOnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todos os vídeos de onboarding (inclusive inativos)' })
  @ApiResponse({ status: 200, description: 'Lista completa' })
  findAll() {
    return this.onboardingService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Criar vídeo de onboarding' })
  @ApiResponse({ status: 201, description: 'Vídeo criado' })
  create(@Body() dto: CreateOnboardingVideoDto) {
    return this.onboardingService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar vídeo de onboarding' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 200, description: 'Vídeo atualizado' })
  update(@Param('id') id: string, @Body() dto: UpdateOnboardingVideoDto) {
    return this.onboardingService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover vídeo de onboarding' })
  @ApiParam({ name: 'id', type: 'string' })
  @ApiResponse({ status: 200 })
  remove(@Param('id') id: string) {
    return this.onboardingService.remove(id);
  }
}
