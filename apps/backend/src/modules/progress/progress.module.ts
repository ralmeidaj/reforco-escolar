import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentProgress } from './student-progress.entity';
import { StudentGrade } from './student-grade.entity';
import { StudentAnnualReport } from './student-annual-report.entity';
import { StudentEnrollment } from '../subjects/student-enrollment.entity';
import { Subject } from '../subjects/subject.entity';
import { GuardianStudent } from '../subjects/guardian-student.entity';
import { ProgressService } from './progress.service';
import { ProgressController } from './progress.controller';

@Module({
  imports: [TypeOrmModule.forFeature([StudentProgress, StudentGrade, StudentAnnualReport, StudentEnrollment, Subject, GuardianStudent])],
  providers: [ProgressService],
  controllers: [ProgressController],
  exports: [ProgressService],
})
export class ProgressModule {}
