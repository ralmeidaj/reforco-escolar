import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StudentProgress } from './student-progress.entity';
import { StudentGrade } from './student-grade.entity';
import { StudentAnnualReport } from './student-annual-report.entity';
import { StudentEnrollment } from '../subjects/student-enrollment.entity';
import { Subject } from '../subjects/subject.entity';
import { GuardianStudent } from '../subjects/guardian-student.entity';
import { UpdateProgressDto } from './dto/update-progress.dto';
import { CreateStudentGradeDto } from './dto/create-student-grade.dto';
import { CreateAnnualReportDto } from './dto/create-annual-report.dto';

@Injectable()
export class ProgressService {
  constructor(
    @InjectRepository(StudentProgress) private readonly progressRepo: Repository<StudentProgress>,
    @InjectRepository(StudentGrade) private readonly gradeRepo: Repository<StudentGrade>,
    @InjectRepository(StudentAnnualReport) private readonly annualReportRepo: Repository<StudentAnnualReport>,
    @InjectRepository(StudentEnrollment) private readonly enrollmentRepo: Repository<StudentEnrollment>,
    @InjectRepository(Subject) private readonly subjectRepo: Repository<Subject>,
    @InjectRepository(GuardianStudent) private readonly guardianStudentRepo: Repository<GuardianStudent>,
  ) {}

  async upsert(tenantId: string, dto: UpdateProgressDto): Promise<StudentProgress> {
    const existing = await this.progressRepo.findOne({
      where: { tenantId, studentId: dto.studentId, subjectId: dto.subjectId },
    });
    if (existing) {
      existing.level = dto.level as any;
      if (dto.notes !== undefined) existing.notes = dto.notes ?? null;
      return this.progressRepo.save(existing);
    }
    const progress = this.progressRepo.create({
      tenantId,
      studentId: dto.studentId,
      subjectId: dto.subjectId,
      level: dto.level as any,
      notes: dto.notes ?? null,
    });
    return this.progressRepo.save(progress);
  }

  async findByStudent(tenantId: string, studentId: string): Promise<StudentProgress[]> {
    return this.progressRepo.find({ where: { tenantId, studentId } });
  }

  async findByStudentAndSubject(tenantId: string, studentId: string, subjectId: string): Promise<StudentProgress | null> {
    return this.progressRepo.findOne({ where: { tenantId, studentId, subjectId } });
  }

  // ── Notas da escola regular ──────────────────────────────────────────────────

  async createGrade(
    tenantId: string,
    recordedBy: string,
    dto: CreateStudentGradeDto,
    recordedByRole?: string,
  ): Promise<StudentGrade> {
    const studentId = recordedByRole === 'student' ? recordedBy : dto.studentId;

    if (recordedByRole === 'guardian') {
      const link = await this.guardianStudentRepo.findOne({
        where: { tenantId, guardianId: recordedBy, studentId },
      });
      if (!link) throw new ForbiddenException('Aluno não está vinculado a este responsável');
    }

    const enrolled = await this.enrollmentRepo.findOne({
      where: { tenantId, studentId, subjectId: dto.subjectId },
    });
    if (!enrolled) throw new BadRequestException('Aluno não está matriculado nesta disciplina');

    const subject = await this.subjectRepo.findOne({ where: { tenantId, id: dto.subjectId } });
    if (!subject) throw new NotFoundException('Disciplina não encontrada');

    const grade = this.gradeRepo.create({
      tenantId,
      studentId,
      recordedBy,
      subject: subject.name,
      subjectId: dto.subjectId,
      unidade: dto.unidade,
      value: dto.value,
    });
    return this.gradeRepo.save(grade);
  }

  async findGradesByStudent(tenantId: string, studentId: string): Promise<StudentGrade[]> {
    return this.gradeRepo.find({ where: { tenantId, studentId }, order: { createdAt: 'DESC' } });
  }

  async deleteGrade(tenantId: string, id: string): Promise<void> {
    const grade = await this.gradeRepo.findOne({ where: { tenantId, id } });
    if (!grade) throw new NotFoundException('Nota não encontrada');
    await this.gradeRepo.remove(grade);
  }

  // ── Relatório anual de desempenho ────────────────────────────────────────────

  async createAnnualReport(tenantId: string, authorId: string, dto: CreateAnnualReportDto): Promise<StudentAnnualReport> {
    const report = this.annualReportRepo.create({
      tenantId,
      studentId: dto.studentId,
      authorId,
      year: dto.year,
      content: dto.content,
    });
    return this.annualReportRepo.save(report);
  }

  async findAnnualReportsByStudent(tenantId: string, studentId: string): Promise<StudentAnnualReport[]> {
    return this.annualReportRepo.find({
      where: { tenantId, studentId },
      relations: { author: true },
      order: { createdAt: 'DESC' },
    });
  }

  async deleteAnnualReport(tenantId: string, id: string): Promise<void> {
    const report = await this.annualReportRepo.findOne({ where: { tenantId, id } });
    if (!report) throw new NotFoundException('Relatório não encontrado');
    await this.annualReportRepo.remove(report);
  }
}
