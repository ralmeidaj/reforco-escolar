import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, IsNull, MoreThanOrEqual } from 'typeorm';
import { randomUUID } from 'crypto';
import { AvailabilitySlot } from './availability-slot.entity';
import { Session, SessionChannel } from './session.entity';
import { Room } from '../rooms/room.entity';
import { CreateAvailabilitySlotDto } from './dto/create-availability-slot.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionStatusDto } from './dto/update-session-status.dto';
import { GoogleCalendarService } from '../../common/google-calendar/google-calendar.service';

@Injectable()
export class SchedulingService {
  constructor(
    @InjectRepository(AvailabilitySlot)
    private slotsRepo: Repository<AvailabilitySlot>,
    @InjectRepository(Session)
    private sessionsRepo: Repository<Session>,
    @InjectRepository(Room)
    private roomsRepo: Repository<Room>,
    private readonly googleCalendar: GoogleCalendarService,
  ) {}

  // ── Availability Slots ────────────────────────────────────────────────────

  createSlot(tenantId: string, dto: CreateAvailabilitySlotDto) {
    const slot = this.slotsRepo.create({ ...dto, tenantId });
    return this.slotsRepo.save(slot);
  }

  findSlots(tenantId: string, teacherId?: string) {
    return this.slotsRepo.find({
      where: { tenantId, ...(teacherId ? { teacherId } : {}) },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async removeSlot(tenantId: string, id: string) {
    const slot = await this.slotsRepo.findOne({ where: { tenantId, id } });
    if (!slot) throw new NotFoundException('Horário não encontrado');
    await this.slotsRepo.remove(slot);
  }

  // ── Sessions ──────────────────────────────────────────────────────────────

  private static readonly MAX_RECURRING_OCCURRENCES = 60;

  // Monta (sem salvar) uma ocorrência: aloca sala e resolve o meetLink quando necessário.
  // resolvedMeetLink: quando informado (mesmo null), é usado como está, sem tentar gerar
  // um novo — usado na recorrência, onde o link já foi resolvido uma única vez pra série toda.
  // Quando omitido (undefined), resolve aqui mesmo — caminho da sessão única, comportamento original.
  private async buildOccurrence(
    tenantId: string,
    dto: CreateSessionDto,
    scheduledAt: Date,
    recurringGroupId: string | null,
    resolvedMeetLink?: string | null,
  ): Promise<Session> {
    let roomId = dto.roomId ?? null;
    if (!roomId) {
      roomId = await this.allocateRoom(tenantId, scheduledAt);
    }

    const channel = (dto.channel ?? 'presencial') as SessionChannel;
    let meetLink: string | null;
    if (resolvedMeetLink !== undefined) {
      meetLink = resolvedMeetLink;
    } else {
      meetLink = dto.meetLink ?? null;
      if (channel === 'online' && !meetLink) {
        meetLink = await this.googleCalendar.createMeetEvent({
          summary: 'Aula de reforço (online)',
          description: `Professor: ${dto.teacherId}${dto.studentId ? ` · Aluno: ${dto.studentId}` : ' · A definir'}`,
          startTime: scheduledAt,
          durationMinutes: dto.durationMinutes ?? 60,
        });
      }
    }

    return this.sessionsRepo.create({
      ...dto,
      tenantId,
      scheduledAt,
      roomId,
      channel,
      meetLink,
      recurringGroupId,
    });
  }

  async createSession(tenantId: string, dto: CreateSessionDto) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (isNaN(scheduledAt.getTime())) throw new BadRequestException('scheduledAt inválido');

    if (!dto.repeatUntil) {
      const session = await this.buildOccurrence(tenantId, dto, scheduledAt, null);
      return this.sessionsRepo.save(session);
    }

    const repeatUntil = new Date(dto.repeatUntil);
    if (isNaN(repeatUntil.getTime())) throw new BadRequestException('repeatUntil inválido');
    // "Repetir até" é inclusivo do dia inteiro — sem isso, um repeatUntil só com data (sem
    // hora) vira meia-noite UTC e excluiria a própria ocorrência daquele dia à tarde/noite.
    repeatUntil.setUTCHours(23, 59, 59, 999);
    if (repeatUntil < scheduledAt) throw new BadRequestException('repeatUntil deve ser igual ou posterior a scheduledAt');

    const occurrenceDates: Date[] = [];
    for (let d = new Date(scheduledAt); d <= repeatUntil; d = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000)) {
      occurrenceDates.push(new Date(d));
    }
    if (occurrenceDates.length > SchedulingService.MAX_RECURRING_OCCURRENCES) {
      throw new BadRequestException(`Intervalo de repetição muito longo — máximo ${SchedulingService.MAX_RECURRING_OCCURRENCES} semanas`);
    }

    const recurringGroupId = randomUUID();

    // Link de Meet gerado uma única vez e reaproveitado em toda a série — é a mesma
    // reunião recorrente, não uma nova sala virtual a cada semana.
    const channel = (dto.channel ?? 'presencial') as SessionChannel;
    let sharedMeetLink: string | null = dto.meetLink ?? null;
    if (channel === 'online' && !sharedMeetLink) {
      sharedMeetLink = await this.googleCalendar.createMeetEvent({
        summary: 'Aula de reforço (online)',
        description: `Professor: ${dto.teacherId}${dto.studentId ? ` · Aluno: ${dto.studentId}` : ' · A definir'}`,
        startTime: scheduledAt,
        durationMinutes: dto.durationMinutes ?? 60,
      });
    }

    const occurrences = await Promise.all(
      occurrenceDates.map((date) => this.buildOccurrence(tenantId, dto, date, recurringGroupId, sharedMeetLink)),
    );
    const sessions = await this.sessionsRepo.save(occurrences);
    return { recurringGroupId, count: sessions.length, sessions };
  }

  async cancelSeries(tenantId: string, recurringGroupId: string): Promise<void> {
    await this.sessionsRepo.delete({ tenantId, recurringGroupId, scheduledAt: MoreThanOrEqual(new Date()) });
  }

  findSessions(tenantId: string, from?: string, to?: string, teacherId?: string, studentId?: string) {
    const where: any = { tenantId };
    if (teacherId) where.teacherId = teacherId;
    if (studentId) where.studentId = studentId;
    if (from && to) {
      where.scheduledAt = Between(new Date(from), new Date(to));
    }
    return this.sessionsRepo.find({
      where,
      order: { scheduledAt: 'ASC' },
      relations: { teacher: true, student: true, subject: true, room: true },
    });
  }

  async findSession(tenantId: string, id: string) {
    const session = await this.sessionsRepo.findOne({
      where: { tenantId, id },
      relations: { teacher: true, student: true, subject: true, room: true },
    });
    if (!session) throw new NotFoundException('Sessão não encontrada');
    return session;
  }

  async updateStatus(tenantId: string, id: string, dto: UpdateSessionStatusDto) {
    const session = await this.sessionsRepo.findOne({ where: { tenantId, id } });
    if (!session) throw new NotFoundException('Sessão não encontrada');

    if (dto.status === 'cancelada' && !dto.cancelReason) {
      throw new BadRequestException('cancelReason é obrigatório ao cancelar');
    }

    session.status = dto.status as any;
    if (dto.cancelReason) session.cancelReason = dto.cancelReason;
    return this.sessionsRepo.save(session);
  }

  async removeSession(tenantId: string, id: string) {
    const session = await this.sessionsRepo.findOne({ where: { tenantId, id } });
    if (!session) throw new NotFoundException('Sessão não encontrada');
    await this.sessionsRepo.remove(session);
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  private async allocateRoom(tenantId: string, scheduledAt: Date): Promise<string | null> {
    const rooms = await this.roomsRepo.find({
      where: { tenantId, fixedGroupId: IsNull() },
      order: { capacity: 'ASC' },
    });

    if (rooms.length === 0) return null;

    const windowStart = new Date(scheduledAt.getTime() - 30 * 60 * 1000);
    const windowEnd   = new Date(scheduledAt.getTime() + 30 * 60 * 1000);

    // Conta quantas sessões ativas cada sala tem no mesmo horário
    const occupancies: Array<{ room_id: string; cnt: string }> = await this.sessionsRepo
      .createQueryBuilder('s')
      .select('s.room_id', 'room_id')
      .addSelect('COUNT(*)', 'cnt')
      .where('s.tenant_id = :tenantId', { tenantId })
      .andWhere('s.scheduled_at BETWEEN :start AND :end', { start: windowStart, end: windowEnd })
      .andWhere('s.status IN (:...statuses)', { statuses: ['agendada', 'confirmada'] })
      .andWhere('s.room_id IS NOT NULL')
      .groupBy('s.room_id')
      .getRawMany();

    const countMap = Object.fromEntries(occupancies.map((r) => [r.room_id, Number(r.cnt)]));

    // Escolhe a sala com menor ocupação atual e que ainda tem espaço
    const available = rooms
      .filter((r) => (countMap[r.id] ?? 0) < r.capacity)
      .sort((a, b) => (countMap[a.id] ?? 0) - (countMap[b.id] ?? 0));

    return available[0]?.id ?? null;
  }
}
