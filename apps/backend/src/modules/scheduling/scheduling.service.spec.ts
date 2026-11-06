import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { SchedulingService } from './scheduling.service';
import { AvailabilitySlot } from './availability-slot.entity';
import { Session } from './session.entity';
import { Room } from '../rooms/room.entity';
import { GoogleCalendarService } from '../../common/google-calendar/google-calendar.service';

const makeQb = () => ({
  select: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  getRawMany: jest.fn().mockResolvedValue([]),
});

const makeSlotsRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((dto: any) => dto),
  save: jest.fn(),
  remove: jest.fn(),
});

const makeSessionsRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((dto: any) => dto),
  save: jest.fn(),
  remove: jest.fn(),
  delete: jest.fn(),
  createQueryBuilder: jest.fn(() => makeQb()),
});

const makeRoomsRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn(),
});

describe('SchedulingService', () => {
  let service: SchedulingService;
  let slotsRepo: ReturnType<typeof makeSlotsRepo>;
  let sessionsRepo: ReturnType<typeof makeSessionsRepo>;
  let roomsRepo: ReturnType<typeof makeRoomsRepo>;
  let googleCalendar: { createMeetEvent: jest.Mock };

  const TENANT = 'tenant-1';

  beforeEach(async () => {
    slotsRepo = makeSlotsRepo();
    sessionsRepo = makeSessionsRepo();
    roomsRepo = makeRoomsRepo();
    googleCalendar = { createMeetEvent: jest.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulingService,
        { provide: getRepositoryToken(AvailabilitySlot), useValue: slotsRepo },
        { provide: getRepositoryToken(Session), useValue: sessionsRepo },
        { provide: getRepositoryToken(Room), useValue: roomsRepo },
        { provide: GoogleCalendarService, useValue: googleCalendar },
      ],
    }).compile();

    service = module.get<SchedulingService>(SchedulingService);
  });

  // ── Availability Slots ────────────────────────────────────────────────────

  describe('createSlot', () => {
    it('cria e retorna o slot', async () => {
      const dto = { teacherId: 'u1', dayOfWeek: 1, startTime: '08:00', endTime: '09:00' };
      const saved = { id: 'sl1', ...dto, tenantId: TENANT };
      slotsRepo.save.mockResolvedValue(saved);
      const result = await service.createSlot(TENANT, dto);
      expect(result).toEqual(saved);
    });
  });

  describe('findSlots', () => {
    it('busca slots do tenant com filtro de professor', async () => {
      slotsRepo.find.mockResolvedValue([]);
      await service.findSlots(TENANT, 'u1');
      expect(slotsRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { tenantId: TENANT, teacherId: 'u1' } }),
      );
    });
  });

  describe('removeSlot', () => {
    it('remove slot existente', async () => {
      const slot = { id: 'sl1', tenantId: TENANT };
      slotsRepo.findOne.mockResolvedValue(slot);
      await service.removeSlot(TENANT, 'sl1');
      expect(slotsRepo.remove).toHaveBeenCalledWith(slot);
    });

    it('lança NotFoundException se slot não existe', async () => {
      slotsRepo.findOne.mockResolvedValue(null);
      await expect(service.removeSlot(TENANT, 'nao-existe')).rejects.toThrow(NotFoundException);
    });
  });

  // ── Sessions ──────────────────────────────────────────────────────────────

  describe('createSession', () => {
    it('cria sessão com data válida', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-01T08:00:00.000Z', durationMinutes: 60,
      };
      const saved = { id: 'sess1', ...dto, tenantId: TENANT, status: 'agendada' };
      sessionsRepo.save.mockResolvedValue(saved);
      const result = await service.createSession(TENANT, dto) as Session;
      expect(result.id).toBe('sess1');
    });

    it('lança BadRequestException com scheduledAt inválido', async () => {
      await expect(
        service.createSession(TENANT, {
          teacherId: 'u1', studentId: 'u2', subjectId: 's1', scheduledAt: 'nao-e-data',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('gera meetLink via Google Calendar para sessão online sem link informado', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-01T08:00:00.000Z', durationMinutes: 60, channel: 'online',
      };
      googleCalendar.createMeetEvent.mockResolvedValue('https://meet.google.com/abc-defg-hij');
      sessionsRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      const result = await service.createSession(TENANT, dto) as Session;

      expect(googleCalendar.createMeetEvent).toHaveBeenCalledWith(
        expect.objectContaining({ durationMinutes: 60 }),
      );
      expect(result.meetLink).toBe('https://meet.google.com/abc-defg-hij');
    });

    it('não chama o Google Calendar quando um meetLink já foi informado', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-01T08:00:00.000Z', channel: 'online',
        meetLink: 'https://meet.google.com/manual-link',
      };
      sessionsRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      const result = await service.createSession(TENANT, dto) as Session;

      expect(googleCalendar.createMeetEvent).not.toHaveBeenCalled();
      expect(result.meetLink).toBe('https://meet.google.com/manual-link');
    });

    it('não chama o Google Calendar para sessão presencial', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-01T08:00:00.000Z',
      };
      sessionsRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      await service.createSession(TENANT, dto);

      expect(googleCalendar.createMeetEvent).not.toHaveBeenCalled();
    });
  });

  describe('createSession com repeatUntil', () => {
    it('gera uma sessão por semana até a data informada, com o mesmo recurringGroupId', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-01T14:00:00.000Z', // quinta-feira
        repeatUntil: '2025-05-15', // inclui mais duas quintas (08 e 15) — 3 ocorrências
      };
      sessionsRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      const result: any = await service.createSession(TENANT, dto);

      expect(result.count).toBe(3);
      expect(result.sessions).toHaveLength(3);
      const groupIds = new Set(result.sessions.map((s: any) => s.recurringGroupId));
      expect(groupIds.size).toBe(1);
      expect(result.recurringGroupId).toBe([...groupIds][0]);
      expect(result.sessions.map((s: any) => s.scheduledAt.toISOString())).toEqual([
        '2025-05-01T14:00:00.000Z',
        '2025-05-08T14:00:00.000Z',
        '2025-05-15T14:00:00.000Z',
      ]);
    });

    it('gera o meetLink uma única vez e reaproveita em todas as ocorrências online', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-01T14:00:00.000Z',
        repeatUntil: '2025-05-15',
        channel: 'online',
      };
      googleCalendar.createMeetEvent.mockResolvedValue('https://meet.google.com/recorrente');
      sessionsRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      const result: any = await service.createSession(TENANT, dto);

      expect(googleCalendar.createMeetEvent).toHaveBeenCalledTimes(1);
      expect(result.sessions.every((s: any) => s.meetLink === 'https://meet.google.com/recorrente')).toBe(true);
    });

    it('lança BadRequestException quando repeatUntil é anterior a scheduledAt', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-05-15T14:00:00.000Z',
        repeatUntil: '2025-05-01',
      };
      await expect(service.createSession(TENANT, dto)).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando o intervalo excede o máximo de semanas', async () => {
      const dto = {
        teacherId: 'u1', studentId: 'u2', subjectId: 's1',
        scheduledAt: '2025-01-01T14:00:00.000Z',
        repeatUntil: '2027-01-01', // mais de 60 semanas à frente
      };
      await expect(service.createSession(TENANT, dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('cancelSeries', () => {
    it('remove só as sessões futuras do grupo', async () => {
      sessionsRepo.delete.mockResolvedValue({ affected: 2 });

      await service.cancelSeries(TENANT, 'group-1');

      expect(sessionsRepo.delete).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: TENANT, recurringGroupId: 'group-1' }),
      );
    });
  });

  describe('findSession', () => {
    it('retorna sessão se encontrada', async () => {
      const session = { id: 'sess1', tenantId: TENANT };
      sessionsRepo.findOne.mockResolvedValue(session);
      const result = await service.findSession(TENANT, 'sess1');
      expect(result).toEqual(session);
    });

    it('lança NotFoundException se sessão não existe', async () => {
      sessionsRepo.findOne.mockResolvedValue(null);
      await expect(service.findSession(TENANT, 'nao-existe')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('atualiza status para confirmada', async () => {
      const session = { id: 'sess1', tenantId: TENANT, status: 'agendada', cancelReason: null };
      sessionsRepo.findOne.mockResolvedValue(session);
      sessionsRepo.save.mockResolvedValue({ ...session, status: 'confirmada' });
      const result = await service.updateStatus(TENANT, 'sess1', { status: 'confirmada' });
      expect(result.status).toBe('confirmada');
    });

    it('lança BadRequestException ao cancelar sem motivo', async () => {
      sessionsRepo.findOne.mockResolvedValue({ id: 'sess1', tenantId: TENANT, status: 'agendada' });
      await expect(
        service.updateStatus(TENANT, 'sess1', { status: 'cancelada' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('cancela com motivo', async () => {
      const session = { id: 'sess1', tenantId: TENANT, status: 'agendada', cancelReason: null };
      sessionsRepo.findOne.mockResolvedValue(session);
      sessionsRepo.save.mockResolvedValue({ ...session, status: 'cancelada', cancelReason: 'Doença' });
      const result = await service.updateStatus(TENANT, 'sess1', { status: 'cancelada', cancelReason: 'Doença' });
      expect(result.status).toBe('cancelada');
      expect(result.cancelReason).toBe('Doença');
    });

    it('lança NotFoundException se sessão não existe', async () => {
      sessionsRepo.findOne.mockResolvedValue(null);
      await expect(
        service.updateStatus(TENANT, 'nao-existe', { status: 'confirmada' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('removeSession', () => {
    it('remove sessão existente', async () => {
      const session = { id: 'sess1', tenantId: TENANT };
      sessionsRepo.findOne.mockResolvedValue(session);
      await service.removeSession(TENANT, 'sess1');
      expect(sessionsRepo.remove).toHaveBeenCalledWith(session);
    });

    it('lança NotFoundException se sessão não existe', async () => {
      sessionsRepo.findOne.mockResolvedValue(null);
      await expect(service.removeSession(TENANT, 'nao-existe')).rejects.toThrow(NotFoundException);
    });
  });
});
