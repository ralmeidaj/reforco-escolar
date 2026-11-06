import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { OnboardingService } from './onboarding.service';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Onboarding')
@ApiBearerAuth()
@Controller()
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Get('onboarding-videos')
  @Roles('tenant_admin')
  @ApiOperation({ summary: 'Listar vídeos de onboarding ativos (metodologia e uso da ferramenta)' })
  @ApiResponse({ status: 200, description: 'Lista de vídeos ativos, ordenada' })
  findActive() {
    return this.onboardingService.findActive();
  }
}
