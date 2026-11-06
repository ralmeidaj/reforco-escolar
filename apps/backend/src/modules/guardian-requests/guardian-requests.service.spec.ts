import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, getDataSourceToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { GuardianRequestsService } from './guardian-requests.service';
import { GuardianRequest } from './guardian-request.entity';
import { GuardianRequestStudent } from './guardian-request-student.entity';
import { User } from '../auth/user.entity';
import { GuardianStudent } from '../subjects/guardian-student.entity';
import { NotificationsService } from '../communication/notifications.service';

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn((dto) => dto),
  update: jest.fn(),
});

describe('GuardianRequestsService', () => {
  let service: GuardianRequestsService;
  let repo: ReturnType<typeof makeRepo>;
  let requestStudentRepo: ReturnType<typeof makeRepo>;
  let userRepo: ReturnType<typeof makeRepo>;
  let notifications: { send: jest.Mock };
  let dataSource: { transaction: jest.Mock };

  const tenantId = 'tenant-1';
  const email = 'pai@example.com';

  beforeEach(async () => {
    repo = makeRepo();
    requestStudentRepo = makeRepo();
    userRepo = makeRepo();
    notifications = { send: jest.fn() };
    dataSource = { transaction: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GuardianRequestsService,
        { provide: getRepositoryToken(GuardianRequest), useValue: repo },
        { provide: getRepositoryToken(GuardianRequestStudent), useValue: requestStudentRepo },
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    service = module.get<GuardianRequestsService>(GuardianRequestsService);
  });

  describe('searchStudents', () => {
    it('retorna vazio para busca muito curta', async () => {
      const result = await service.searchStudents(tenantId, 'a');
      expect(result).toEqual([]);
      expect(userRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('lança ConflictException quando o e-mail já existe como usuário real', async () => {
      userRepo.findOne.mockResolvedValue({ id: 'u-1' });
      await expect(service.create(tenantId, { name: 'Pai', email, password: '123456', studentIds: ['s-1'] }))
        .rejects.toThrow(ConflictException);
    });

    it('lança ConflictException quando já existe solicitação pendente', async () => {
      userRepo.findOne.mockResolvedValue(null);
      repo.findOne.mockResolvedValue({ id: 'req-1', status: 'pending' });
      await expect(service.create(tenantId, { name: 'Pai', email, password: '123456', studentIds: ['s-1'] }))
        .rejects.toThrow(ConflictException);
    });

    it('cria a solicitação e notifica todos os admins do tenant', async () => {
      userRepo.findOne.mockResolvedValue(null);
      repo.findOne.mockResolvedValue(null);
      repo.save.mockResolvedValue({ id: 'req-1', tenantId, email });
      userRepo.find.mockResolvedValue([{ id: 'admin-1' }, { id: 'admin-2' }]);

      await service.create(tenantId, { name: 'Pai', email, password: '123456', studentIds: ['s-1', 's-2'] });

      expect(requestStudentRepo.save).toHaveBeenCalled();
      expect(notifications.send).toHaveBeenCalledTimes(2);
      expect(notifications.send).toHaveBeenCalledWith(expect.objectContaining({ tenantId, userId: 'admin-1' }));
    });
  });

  describe('approve', () => {
    function mockManager() {
      const requestRepoTx = makeRepo();
      const requestStudentRepoTx = makeRepo();
      const usersRepoTx = makeRepo();
      const guardianStudentRepoTx = makeRepo();
      const manager = {
        getRepository: jest.fn((entity: any) => {
          if (entity === GuardianRequest) return requestRepoTx;
          if (entity === GuardianRequestStudent) return requestStudentRepoTx;
          if (entity === User) return usersRepoTx;
          if (entity === GuardianStudent) return guardianStudentRepoTx;
          throw new Error(`Unexpected entity in test: ${entity}`);
        }),
      };
      return { manager, requestRepoTx, requestStudentRepoTx, usersRepoTx, guardianStudentRepoTx };
    }

    it('lança NotFoundException quando a solicitação não existe', async () => {
      const { manager, requestRepoTx } = mockManager();
      requestRepoTx.findOne.mockResolvedValue(null);
      dataSource.transaction.mockImplementation((cb) => cb(manager));

      await expect(service.approve(tenantId, 'ghost', 'admin-1')).rejects.toThrow(NotFoundException);
    });

    it('lança ConflictException quando a solicitação já foi revisada', async () => {
      const { manager, requestRepoTx } = mockManager();
      requestRepoTx.findOne.mockResolvedValue({ id: 'req-1', status: 'approved' });
      dataSource.transaction.mockImplementation((cb) => cb(manager));

      await expect(service.approve(tenantId, 'req-1', 'admin-1')).rejects.toThrow(ConflictException);
    });

    it('lança ConflictException quando duas aprovações concorrem (update não afeta nenhuma linha)', async () => {
      const { manager, requestRepoTx } = mockManager();
      requestRepoTx.findOne.mockResolvedValue({ id: 'req-1', status: 'pending', email });
      requestRepoTx.update.mockResolvedValue({ affected: 0 });
      dataSource.transaction.mockImplementation((cb) => cb(manager));

      await expect(service.approve(tenantId, 'req-1', 'admin-1')).rejects.toThrow(ConflictException);
    });

    it('cria o usuário e vincula os alunos existentes, pulando os que não existem mais', async () => {
      const { manager, requestRepoTx, requestStudentRepoTx, usersRepoTx, guardianStudentRepoTx } = mockManager();
      requestRepoTx.findOne.mockResolvedValue({ id: 'req-1', status: 'pending', email, name: 'Pai', passwordHash: 'hash' });
      requestRepoTx.update.mockResolvedValue({ affected: 1 });
      usersRepoTx.findOne.mockResolvedValue(null);
      usersRepoTx.save.mockResolvedValue({ id: 'user-1' });
      requestStudentRepoTx.find.mockResolvedValue([{ studentId: 's-1' }, { studentId: 's-2-excluido' }]);
      usersRepoTx.find.mockResolvedValue([{ id: 's-1' }]);
      dataSource.transaction.mockImplementation((cb) => cb(manager));

      const result = await service.approve(tenantId, 'req-1', 'admin-1');

      expect(result).toEqual({ userId: 'user-1' });
      expect(usersRepoTx.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'guardian', emailVerified: true }));
      expect(guardianStudentRepoTx.save).toHaveBeenCalledWith([
        expect.objectContaining({ guardianId: 'user-1', studentId: 's-1' }),
      ]);
    });

    it('lança ConflictException quando o e-mail já virou usuário real entre o pedido e a aprovação', async () => {
      const { manager, requestRepoTx, usersRepoTx } = mockManager();
      requestRepoTx.findOne.mockResolvedValue({ id: 'req-1', status: 'pending', email });
      requestRepoTx.update.mockResolvedValue({ affected: 1 });
      usersRepoTx.findOne.mockResolvedValue({ id: 'existing' });
      dataSource.transaction.mockImplementation((cb) => cb(manager));

      await expect(service.approve(tenantId, 'req-1', 'admin-1')).rejects.toThrow(ConflictException);
    });
  });

  describe('reject', () => {
    it('marca como rejeitada com o motivo informado', async () => {
      repo.update.mockResolvedValue({ affected: 1 });
      await service.reject(tenantId, 'req-1', 'admin-1', { reason: 'Não reconhecido' });
      expect(repo.update).toHaveBeenCalledWith(
        { tenantId, id: 'req-1', status: 'pending' },
        expect.objectContaining({ status: 'rejected', rejectionReason: 'Não reconhecido' }),
      );
    });

    it('lança NotFoundException quando não há solicitação pendente com esse id', async () => {
      repo.update.mockResolvedValue({ affected: 0 });
      await expect(service.reject(tenantId, 'ghost', 'admin-1', {})).rejects.toThrow(NotFoundException);
    });
  });
});
