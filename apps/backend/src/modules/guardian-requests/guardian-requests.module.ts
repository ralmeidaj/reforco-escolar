import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GuardianRequest } from './guardian-request.entity';
import { GuardianRequestStudent } from './guardian-request-student.entity';
import { User } from '../auth/user.entity';
import { GuardianStudent } from '../subjects/guardian-student.entity';
import { GuardianRequestsService } from './guardian-requests.service';
import { GuardianRequestsController } from './guardian-requests.controller';
import { CommunicationModule } from '../communication/communication.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GuardianRequest, GuardianRequestStudent, User, GuardianStudent]),
    CommunicationModule,
  ],
  providers: [GuardianRequestsService],
  controllers: [GuardianRequestsController],
})
export class GuardianRequestsModule {}
