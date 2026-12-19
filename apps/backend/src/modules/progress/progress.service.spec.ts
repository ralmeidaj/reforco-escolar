import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ProgressService } from './progress.service';
import { StudentProgress } from './student-progress.entity';
import { StudentGrade } from './student-grade.entity';
import { StudentAnnualReport } from './student-annual-report.entity';
import { StudentEnrollment } from '../subjects/student-enrollment.entity';
import { Subject } from '../subjects/subject.entity';
import { GuardianStudent } from '../subjects/guardian-student.entity';

const makeRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn((dto) => dto),
  remove: jest.fn(),
});

describe('ProgressService', () => {
  let service: ProgressService;
  let repo: ReturnType<typeof makeRepo>;
  let gradeRepo: ReturnType<typeof makeRepo>;
  let annualReportRepo: ReturnType<typeof makeRepo>;
  let enrollmentRepo: ReturnType<typeof makeRepo>;
  let subjectRepo: ReturnType<typeof makeRepo>;
  let guardianStudentRepo: ReturnType<typeof makeRepo>;

  const tenantId = 'tenant-1';
  const studentId = 'student-1';
  const subjectId = 'subject-1';
  const teacherId = 'teacher-1';

  beforeEach(async () => {
    repo = makeRepo();
    gradeRepo = makeRepo();
    annualReportRepo = makeRepo();
    enrollmentRepo = makeRepo();
    subjectRepo = makeRepo();
    guardianStudentRepo = makeRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProgressService,
        { provide: getRepositoryToken(StudentProgress), useValue: repo },
        { provide: getRepositoryToken(StudentGrade), useValue: gradeRepo },
        { provide: getRepositoryToken(StudentAnnualReport), useValue: annualReportRepo },
        { provide: getRepositoryToken(StudentEnrollment), useValue: enrollmentRepo },
        { provide: getRepositoryToken(Subject), useValue: subjectRepo },
        { provide: getRepositoryToken(GuardianStudent), useValue: guardianStudentRepo },
      ],
    }).compile();

    service = module.get<ProgressService>(ProgressService);
  });

  describe('upsert', () => {
    it('creates a new progress entry when none exists', async () => {
      repo.findOne.mockResolvedValue(null);
      const saved = { id: 'p-1', tenantId, studentId, subjectId, level: 'iniciante', notes: null };
      repo.save.mockResolvedValue(saved);

      const result = await service.upsert(tenantId, { studentId, subjectId, level: 'iniciante' });
      expect(repo.create).toHaveBeenCalled();
      expect(result.level).toBe('iniciante');
    });

    it('updates level when entry already exists', async () => {
      const existing = { id: 'p-1', tenantId, studentId, subjectId, level: 'iniciante', notes: null };
      repo.findOne.mockResolvedValue(existing);
      repo.save.mockResolvedValue({ ...existing, level: 'intermediario' });

      const result = await service.upsert(tenantId, { studentId, subjectId, level: 'intermediario' });
      expect(repo.create).not.toHaveBeenCalled();
      expect(result.level).toBe('intermediario');
    });

    it('sets notes when provided', async () => {
      repo.findOne.mockResolvedValue(null);
      repo.save.mockImplementation((v) => Promise.resolve(v));

      await service.upsert(tenantId, { studentId, subjectId, level: 'basico', notes: 'Good progress' });
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ notes: 'Good progress' }));
    });
  });

  describe('findByStudent', () => {
    it('returns all progress entries for student', async () => {
      const list = [{ id: 'p-1', studentId }];
      repo.find.mockResolvedValue(list);

      const result = await service.findByStudent(tenantId, studentId);
      expect(repo.find).toHaveBeenCalledWith({ where: { tenantId, studentId } });
      expect(result).toHaveLength(1);
    });
  });

  describe('findByStudentAndSubject', () => {
    it('returns specific progress entry', async () => {
      const entry = { id: 'p-1', studentId, subjectId };
      repo.findOne.mockResolvedValue(entry);

      const result = await service.findByStudentAndSubject(tenantId, studentId, subjectId);
      expect(result).toBe(entry);
    });

    it('returns null when not found', async () => {
      repo.findOne.mockResolvedValue(null);
      const result = await service.findByStudentAndSubject(tenantId, studentId, subjectId);
      expect(result).toBeNull();
    });
  });

  describe('createGrade', () => {
    it('cria a nota com recordedBy vindo de fora do dto', async () => {
      enrollmentRepo.findOne.mockResolvedValue({ id: 'e-1', tenantId, studentId, subjectId });
      subjectRepo.findOne.mockResolvedValue({ id: subjectId, name: 'Matemática' });
      gradeRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'g-1', ...v }));

      const result = await service.createGrade(tenantId, teacherId, {
        studentId, subjectId, unidade: '1', value: 8.5,
      });

      expect(gradeRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        tenantId, studentId, recordedBy: teacherId, subject: 'Matemática', subjectId, unidade: '1', value: 8.5,
      }));
      expect(result.id).toBe('g-1');
    });

    it('lança BadRequestException quando o aluno não está matriculado na disciplina', async () => {
      enrollmentRepo.findOne.mockResolvedValue(null);

      await expect(service.createGrade(tenantId, teacherId, {
        studentId, subjectId, unidade: '1', value: 8.5,
      })).rejects.toThrow(BadRequestException);

      expect(subjectRepo.findOne).not.toHaveBeenCalled();
      expect(gradeRepo.save).not.toHaveBeenCalled();
    });

    it('lança NotFoundException quando a disciplina não existe', async () => {
      enrollmentRepo.findOne.mockResolvedValue({ id: 'e-1', tenantId, studentId, subjectId });
      subjectRepo.findOne.mockResolvedValue(null);

      await expect(service.createGrade(tenantId, teacherId, {
        studentId, subjectId, unidade: '1', value: 8.5,
      })).rejects.toThrow(NotFoundException);

      expect(gradeRepo.save).not.toHaveBeenCalled();
    });

    it('aluno lançando a própria nota ignora studentId do dto e usa o próprio id', async () => {
      enrollmentRepo.findOne.mockResolvedValue({ id: 'e-1', tenantId, studentId, subjectId });
      subjectRepo.findOne.mockResolvedValue({ id: subjectId, name: 'Matemática' });
      gradeRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'g-1', ...v }));

      await service.createGrade(tenantId, studentId, {
        studentId: 'outro-aluno', subjectId, unidade: '1', value: 9,
      }, 'student');

      expect(enrollmentRepo.findOne).toHaveBeenCalledWith({ where: { tenantId, studentId, subjectId } });
      expect(gradeRepo.create).toHaveBeenCalledWith(expect.objectContaining({ studentId, recordedBy: studentId }));
    });

    it('responsável lançando nota de aluno vinculado a ele funciona normalmente', async () => {
      const guardianId = 'guardian-1';
      guardianStudentRepo.findOne.mockResolvedValue({ id: 'gs-1', tenantId, guardianId, studentId });
      enrollmentRepo.findOne.mockResolvedValue({ id: 'e-1', tenantId, studentId, subjectId });
      subjectRepo.findOne.mockResolvedValue({ id: subjectId, name: 'Matemática' });
      gradeRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'g-1', ...v }));

      await service.createGrade(tenantId, guardianId, {
        studentId, subjectId, unidade: '1', value: 9,
      }, 'guardian');

      expect(guardianStudentRepo.findOne).toHaveBeenCalledWith({ where: { tenantId, guardianId, studentId } });
      expect(gradeRepo.save).toHaveBeenCalled();
    });

    it('lança ForbiddenException quando o responsável tenta lançar nota de aluno não vinculado a ele', async () => {
      guardianStudentRepo.findOne.mockResolvedValue(null);

      await expect(service.createGrade(tenantId, 'guardian-1', {
        studentId, subjectId, unidade: '1', value: 9,
      }, 'guardian')).rejects.toThrow(ForbiddenException);

      expect(enrollmentRepo.findOne).not.toHaveBeenCalled();
      expect(gradeRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findGradesByStudent', () => {
    it('filtra por tenant e aluno', async () => {
      const grades = [{ id: 'g-1', studentId }];
      gradeRepo.find.mockResolvedValue(grades);

      const result = await service.findGradesByStudent(tenantId, studentId);

      expect(gradeRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId, studentId } }));
      expect(result).toEqual(grades);
    });
  });

  describe('deleteGrade', () => {
    it('remove a nota quando encontrada', async () => {
      const grade = { id: 'g-1', tenantId };
      gradeRepo.findOne.mockResolvedValue(grade);

      await service.deleteGrade(tenantId, 'g-1');

      expect(gradeRepo.remove).toHaveBeenCalledWith(grade);
    });

    it('lança NotFoundException quando não encontrada', async () => {
      gradeRepo.findOne.mockResolvedValue(null);
      await expect(service.deleteGrade(tenantId, 'ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('createAnnualReport', () => {
    it('cria o relatório com o authorId vindo de fora do dto', async () => {
      annualReportRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'r-1', ...v }));

      const result = await service.createAnnualReport(tenantId, teacherId, {
        studentId, year: 2026, content: 'Aluno evoluiu bastante em matemática este ano.',
      });

      expect(annualReportRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        tenantId, studentId, authorId: teacherId, year: 2026, content: 'Aluno evoluiu bastante em matemática este ano.',
      }));
      expect(result.id).toBe('r-1');
    });
  });

  describe('findAnnualReportsByStudent', () => {
    it('filtra por tenant e aluno, com autor populado e mais recente primeiro', async () => {
      const reports = [{ id: 'r-1', studentId, author: { id: teacherId, name: 'Prof. João' } }];
      annualReportRepo.find.mockResolvedValue(reports);

      const result = await service.findAnnualReportsByStudent(tenantId, studentId);

      expect(annualReportRepo.find).toHaveBeenCalledWith(expect.objectContaining({
        where: { tenantId, studentId },
        relations: { author: true },
        order: { createdAt: 'DESC' },
      }));
      expect(result).toEqual(reports);
    });
  });

  describe('deleteAnnualReport', () => {
    it('remove o relatório quando encontrado', async () => {
      const report = { id: 'r-1', tenantId };
      annualReportRepo.findOne.mockResolvedValue(report);

      await service.deleteAnnualReport(tenantId, 'r-1');

      expect(annualReportRepo.remove).toHaveBeenCalledWith(report);
    });

    it('lança NotFoundException quando não encontrado', async () => {
      annualReportRepo.findOne.mockResolvedValue(null);
      await expect(service.deleteAnnualReport(tenantId, 'ghost')).rejects.toThrow(NotFoundException);
    });
  });
});
