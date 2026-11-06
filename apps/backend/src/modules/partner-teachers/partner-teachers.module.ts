import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PartnerTeacher } from './partner-teacher.entity';
import { PartnerTeacherSubject } from './partner-teacher-subject.entity';
import { PartnerTeacherSession } from './partner-teacher-session.entity';
import { PartnerTeachersService } from './partner-teachers.service';
import { PartnerTeachersController } from './partner-teachers.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PartnerTeacher, PartnerTeacherSubject, PartnerTeacherSession])],
  providers: [PartnerTeachersService],
  controllers: [PartnerTeachersController],
})
export class PartnerTeachersModule {}
