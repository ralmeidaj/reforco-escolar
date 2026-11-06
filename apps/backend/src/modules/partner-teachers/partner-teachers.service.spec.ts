import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { PartnerTeachersService } from './partner-teachers.service';
import { PartnerTeacher } from './partner-teacher.entity';
import { PartnerTeacherSubject } from './partner-teacher-subject.entity';
import { PartnerTeacherSession } from './partner-teacher-session.entity';

const makeQb = () => ({
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
});

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn((dto) => dto),
  remove: jest.fn(),
  delete: jest.fn(),
  query: jest.fn(),
  createQueryBuilder: jest.fn(() => makeQb()),
});

describe('PartnerTeachersService', () => {
  let service: PartnerTeachersService;
  let repo: ReturnType<typeof makeRepo>;
  let subjectLinkRepo: ReturnType<typeof makeRepo>;
  let sessionRepo: ReturnType<typeof makeRepo>;

  const tenantId = 'tenant-1';
  const partnerId = 'partner-1';

  beforeEach(async () => {
    repo = makeRepo();
    subjectLinkRepo = makeRepo();
    sessionRepo = makeRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PartnerTeachersService,
        { provide: getRepositoryToken(PartnerTeacher), useValue: repo },
        { provide: getRepositoryToken(PartnerTeacherSubject), useValue: subjectLinkRepo },
        { provide: getRepositoryToken(PartnerTeacherSession), useValue: sessionRepo },
      ],
    }).compile();

    service = module.get<PartnerTeachersService>(PartnerTeachersService);
  });

  describe('create', () => {
    it('cria o parceiro e sincroniza as disciplinas', async () => {
      repo.save.mockResolvedValue({ id: partnerId, tenantId, name: 'João', valuePerClass: 50 });
      repo.findOne.mockResolvedValue({ id: partnerId, tenantId, name: 'João', valuePerClass: 50 });
      subjectLinkRepo.find.mockResolvedValue([]);

      await service.create(tenantId, { name: 'João', valuePerClass: 50, subjectIds: ['s-1', 's-2'] });

      expect(subjectLinkRepo.delete).toHaveBeenCalledWith({ tenantId, partnerTeacherId: partnerId });
      expect(subjectLinkRepo.save).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('lança NotFoundException quando o parceiro não existe', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.findOne(tenantId, 'ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('desativa (soft delete) em vez de apagar', async () => {
      const partner = { id: partnerId, tenantId, active: true };
      repo.findOne.mockResolvedValue(partner);
      repo.save.mockImplementation((v: any) => Promise.resolve(v));
      await service.remove(tenantId, partnerId);
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ active: false }));
      expect(repo.remove).not.toHaveBeenCalled();
    });
  });

  describe('registerSession', () => {
    it('lança NotFoundException quando o parceiro não existe', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.registerSession(tenantId, 'ghost', 'admin-1', { classDate: '2026-01-10' }))
        .rejects.toThrow(NotFoundException);
    });

    it('usa o valuePerClass vigente quando value não é informado', async () => {
      repo.findOne.mockResolvedValue({ id: partnerId, tenantId, valuePerClass: 80 });
      sessionRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'sess-1', ...v }));

      const result = await service.registerSession(tenantId, partnerId, 'admin-1', { classDate: '2026-01-10' });

      expect(sessionRepo.create).toHaveBeenCalledWith(expect.objectContaining({ value: 80 }));
      expect(result.value).toBe(80);
    });

    it('usa o value informado no lançamento em vez do valuePerClass do parceiro', async () => {
      repo.findOne.mockResolvedValue({ id: partnerId, tenantId, valuePerClass: 80 });
      sessionRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      const result = await service.registerSession(tenantId, partnerId, 'admin-1', { classDate: '2026-01-10', value: 120 });

      expect(result.value).toBe(120);
    });
  });

  describe('getMonthlyReport', () => {
    it('agrega por parceiro usando SQL raw', async () => {
      sessionRepo.query.mockResolvedValue([
        { partner_teacher_id: partnerId, name: 'João', sessions_count: '3', total_value: '240.00' },
      ]);

      const result = await service.getMonthlyReport(tenantId, 2026, 1);

      expect(sessionRepo.query).toHaveBeenCalledWith(expect.any(String), [tenantId, 2026, 1]);
      expect(result).toEqual([{ partnerTeacherId: partnerId, name: 'João', sessionsCount: 3, totalValue: 240 }]);
    });
  });
});
