import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PartnerTeacher } from './partner-teacher.entity';
import { PartnerTeacherSubject } from './partner-teacher-subject.entity';
import { PartnerTeacherSession } from './partner-teacher-session.entity';
import { CreatePartnerTeacherDto } from './dto/create-partner-teacher.dto';
import { UpdatePartnerTeacherDto } from './dto/update-partner-teacher.dto';
import { CreatePartnerTeacherSessionDto } from './dto/create-partner-teacher-session.dto';

@Injectable()
export class PartnerTeachersService {
  constructor(
    @InjectRepository(PartnerTeacher) private readonly repo: Repository<PartnerTeacher>,
    @InjectRepository(PartnerTeacherSubject) private readonly subjectLinkRepo: Repository<PartnerTeacherSubject>,
    @InjectRepository(PartnerTeacherSession) private readonly sessionRepo: Repository<PartnerTeacherSession>,
  ) {}

  private async syncSubjects(tenantId: string, partnerTeacherId: string, subjectIds: string[]): Promise<void> {
    await this.subjectLinkRepo.delete({ tenantId, partnerTeacherId });
    const links = subjectIds.map((subjectId) => this.subjectLinkRepo.create({ tenantId, partnerTeacherId, subjectId }));
    await this.subjectLinkRepo.save(links);
  }

  async create(tenantId: string, dto: CreatePartnerTeacherDto): Promise<PartnerTeacher> {
    const partner = this.repo.create({
      tenantId,
      name: dto.name,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
      notes: dto.notes ?? null,
      valuePerClass: dto.valuePerClass,
    });
    const saved = await this.repo.save(partner);
    await this.syncSubjects(tenantId, saved.id, dto.subjectIds);
    return this.findOne(tenantId, saved.id);
  }

  async findAll(tenantId: string): Promise<PartnerTeacher[]> {
    const partners = await this.repo.find({ where: { tenantId }, order: { name: 'ASC' } });
    const links = await this.subjectLinkRepo.find({ where: { tenantId }, relations: { subject: true } });
    return partners.map((p) => ({
      ...p,
      subjects: links.filter((l) => l.partnerTeacherId === p.id).map((l) => l.subject),
    })) as any;
  }

  async findOne(tenantId: string, id: string): Promise<PartnerTeacher> {
    const partner = await this.repo.findOne({ where: { tenantId, id } });
    if (!partner) throw new NotFoundException('Professor parceiro não encontrado');
    const links = await this.subjectLinkRepo.find({ where: { tenantId, partnerTeacherId: id }, relations: { subject: true } });
    return { ...partner, subjects: links.map((l) => l.subject) } as any;
  }

  async update(tenantId: string, id: string, dto: UpdatePartnerTeacherDto): Promise<PartnerTeacher> {
    const partner = await this.repo.findOne({ where: { tenantId, id } });
    if (!partner) throw new NotFoundException('Professor parceiro não encontrado');
    if (dto.name !== undefined) partner.name = dto.name;
    if (dto.email !== undefined) partner.email = dto.email;
    if (dto.phone !== undefined) partner.phone = dto.phone;
    if (dto.notes !== undefined) partner.notes = dto.notes;
    if (dto.valuePerClass !== undefined) partner.valuePerClass = dto.valuePerClass;
    if (dto.active !== undefined) partner.active = dto.active;
    await this.repo.save(partner);
    if (dto.subjectIds !== undefined) await this.syncSubjects(tenantId, id, dto.subjectIds);
    return this.findOne(tenantId, id);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const partner = await this.repo.findOne({ where: { tenantId, id } });
    if (!partner) throw new NotFoundException('Professor parceiro não encontrado');
    partner.active = false;
    await this.repo.save(partner);
  }

  async registerSession(
    tenantId: string,
    partnerTeacherId: string,
    registeredById: string,
    dto: CreatePartnerTeacherSessionDto,
  ): Promise<PartnerTeacherSession> {
    const partner = await this.repo.findOne({ where: { tenantId, id: partnerTeacherId } });
    if (!partner) throw new NotFoundException('Professor parceiro não encontrado');
    const session = this.sessionRepo.create({
      tenantId,
      partnerTeacherId,
      subjectId: dto.subjectId ?? null,
      classDate: dto.classDate,
      value: dto.value ?? partner.valuePerClass,
      notes: dto.notes ?? null,
      registeredById,
    });
    return this.sessionRepo.save(session);
  }

  async findSessions(tenantId: string, partnerTeacherId: string, year?: number, month?: number): Promise<PartnerTeacherSession[]> {
    const qb = this.sessionRepo.createQueryBuilder('s')
      .leftJoinAndSelect('s.subject', 'subject')
      .where('s.tenant_id = :tenantId', { tenantId })
      .andWhere('s.partner_teacher_id = :partnerTeacherId', { partnerTeacherId });
    if (year) qb.andWhere('EXTRACT(YEAR FROM s.class_date) = :year', { year });
    if (month) qb.andWhere('EXTRACT(MONTH FROM s.class_date) = :month', { month });
    qb.orderBy('s.class_date', 'DESC');
    return qb.getMany();
  }

  async removeSession(tenantId: string, sessionId: string): Promise<void> {
    const session = await this.sessionRepo.findOne({ where: { tenantId, id: sessionId } });
    if (!session) throw new NotFoundException('Lançamento não encontrado');
    await this.sessionRepo.remove(session);
  }

  async getMonthlyReport(tenantId: string, year: number, month: number): Promise<{ partnerTeacherId: string; name: string; sessionsCount: number; totalValue: number }[]> {
    const rows: { partner_teacher_id: string; name: string; sessions_count: string; total_value: string }[] = await this.sessionRepo.query(
      `SELECT s.partner_teacher_id, p.name, COUNT(*) as sessions_count, SUM(s.value) as total_value
       FROM partner_teacher_sessions s
       JOIN partner_teachers p ON p.id = s.partner_teacher_id
       WHERE s.tenant_id = $1
         AND EXTRACT(YEAR FROM s.class_date) = $2
         AND EXTRACT(MONTH FROM s.class_date) = $3
       GROUP BY s.partner_teacher_id, p.name
       ORDER BY p.name`,
      [tenantId, year, month],
    );
    return rows.map((r) => ({
      partnerTeacherId: r.partner_teacher_id,
      name: r.name,
      sessionsCount: Number(r.sessions_count),
      totalValue: Number(r.total_value),
    }));
  }
}
