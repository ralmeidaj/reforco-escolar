import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OnboardingVideo } from './onboarding-video.entity';
import { OnboardingService } from './onboarding.service';
import { OnboardingController } from './onboarding.controller';
import { SuperAdminOnboardingController } from './super-admin-onboarding.controller';

@Module({
  imports: [TypeOrmModule.forFeature([OnboardingVideo])],
  providers: [OnboardingService],
  controllers: [OnboardingController, SuperAdminOnboardingController],
})
export class OnboardingModule {}
