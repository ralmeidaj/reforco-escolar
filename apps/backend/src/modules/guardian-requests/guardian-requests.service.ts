import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, ILike, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { GuardianRequest } from './guardian-request.entity';
import { GuardianRequestStudent } from './guardian-request-student.entity';
import { User, UserRole } from '../auth/user.entity';
import { GuardianStudent } from '../subjects/guardian-student.entity';
import { CreateGuardianRequestDto } from './dto/create-guardian-request.dto';
import { ReviewGuardianRequestDto } from './dto/review-guardian-request.dto';
import { NotificationsService } from '../communication/notifications.service';

@Injectable()
export class GuardianRequestsService {
  constructor(
    @InjectRepository(GuardianRequest) private readonly repo: Repository<GuardianRequest>,
    @InjectRepository(GuardianRequestStudent) private readonly requestStudentRepo: Repository<GuardianRequestStudent>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  async searchStudents(tenantId: string, q: string): Promise<{ id: string; name: string }[]> {
    if (!q || q.length < 2) return [];
    return this.userRepo.find({
      where: { tenantId, role: 'student' as UserRole, name: ILike(`%${q}%`), deletedAt: IsNull() },
      select: { id: true, name: true },
      take: 10,
      order: { name: 'ASC' },
    });
  }

  async create(tenantId: string, dto: CreateGuardianRequestDto): Promise<GuardianRequest> {
    const existingUser = await this.userRepo.findOne({ where: { tenantId, email: dto.email } });
    if (existingUser) throw new ConflictException('E-mail já cadastrado nesta escola');

    const pendingRequest = await this.repo.findOne({ where: { tenantId, email: dto.email, status: 'pending' } });
    if (pendingRequest) throw new ConflictException('Já existe uma solicitação pendente para este e-mail');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const request = this.repo.create({ tenantId, name: dto.name, email: dto.email, passwordHash });
    const saved = await this.repo.save(request);

    const links = dto.studentIds.map((studentId) => this.requestStudentRepo.create({ guardianRequestId: saved.id, studentId }));
    await this.requestStudentRepo.save(links);

    const admins = await this.userRepo.find({ where: { tenantId, role: 'tenant_admin' as UserRole } });
    for (const admin of admins) {
      await this.notifications.send({
        tenantId,
        userId: admin.id,
        title: 'Novo pedido de acesso de responsável',
        body: `${dto.name} (${dto.email}) solicitou acesso como responsável.`,
        type: 'info',
      });
    }

    return saved;
  }

  async findAll(tenantId: string, status?: string): Promise<(GuardianRequest & { students: { id: string; name: string }[] })[]> {
    const where: any = { tenantId };
    if (status) where.status = status;
    const requests = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    if (requests.length === 0) return [];

    const links = await this.requestStudentRepo.find({
      where: { guardianRequestId: In(requests.map((r) => r.id)) },
      relations: { student: true },
    });

    return requests.map((r) => ({
      ...r,
      students: links.filter((l) => l.guardianRequestId === r.id).map((l) => ({ id: l.student.id, name: l.student.name })),
    })) as any;
  }

  async approve(tenantId: string, id: string, reviewerId: string): Promise<{ userId: string }> {
    return this.dataSource.transaction(async (manager) => {
      const requestRepo = manager.getRepository(GuardianRequest);
      const requestStudentRepo = manager.getRepository(GuardianRequestStudent);
      const usersRepo = manager.getRepository(User);
      const guardianStudentRepo = manager.getRepository(GuardianStudent);

      const request = await requestRepo.findOne({ where: { tenantId, id } });
      if (!request) throw new NotFoundException('Solicitação não encontrada');

      // Leitura rápida falha cedo com mensagem clara; a atualização condicionada abaixo
      // é quem de fato impede a corrida de duas aprovações simultâneas da mesma solicitação.
      if (request.status !== 'pending') throw new ConflictException('Solicitação já foi revisada');
      const updateResult = await requestRepo.update({ id, status: 'pending' }, {
        status: 'approved', reviewedById: reviewerId, reviewedAt: new Date(),
      });
      if (updateResult.affected !== 1) throw new ConflictException('Solicitação já foi revisada');

      const existingUser = await usersRepo.findOne({ where: { tenantId, email: request.email } });
      if (existingUser) throw new ConflictException('E-mail já cadastrado nesta escola');

      const user = usersRepo.create({
        tenantId,
        name: request.name,
        email: request.email,
        passwordHash: request.passwordHash,
        role: 'guardian' as UserRole,
        emailVerified: true,
      });
      const savedUser = await usersRepo.save(user);

      const links = await requestStudentRepo.find({ where: { guardianRequestId: id } });
      const studentIds = links.map((l) => l.studentId);
      // Aluno pode ter sido excluído entre o pedido e a aprovação — pula o vínculo em vez de falhar tudo
      const existingStudents = await usersRepo.find({ where: { id: In(studentIds), tenantId } });
      const existingStudentIds = new Set(existingStudents.map((s) => s.id));

      const guardianLinks = studentIds
        .filter((studentId) => existingStudentIds.has(studentId))
        .map((studentId) => guardianStudentRepo.create({ tenantId, guardianId: savedUser.id, studentId }));
      if (guardianLinks.length > 0) await guardianStudentRepo.save(guardianLinks);

      return { userId: savedUser.id };
    });
  }

  async reject(tenantId: string, id: string, reviewerId: string, dto: ReviewGuardianRequestDto): Promise<void> {
    const result = await this.repo.update({ tenantId, id, status: 'pending' }, {
      status: 'rejected',
      reviewedById: reviewerId,
      reviewedAt: new Date(),
      rejectionReason: dto.reason ?? null,
    });
    if (result.affected !== 1) throw new NotFoundException('Solicitação não encontrada ou já revisada');
  }
}
