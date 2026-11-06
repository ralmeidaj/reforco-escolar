import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn,
} from 'typeorm';
import { Tenant } from '../tenants/tenant.entity';
import { User } from '../auth/user.entity';
import { Subject } from '../subjects/subject.entity';
import { PartnerTeacher } from './partner-teacher.entity';

const decimalTransformer = { to: (v: number) => v, from: (v: string) => parseFloat(v) };

@Entity('partner_teacher_sessions')
export class PartnerTeacherSession {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @ManyToOne(() => Tenant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'tenant_id' }) tenant: Tenant;
  @Column({ name: 'partner_teacher_id' }) partnerTeacherId: string;
  @ManyToOne(() => PartnerTeacher, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'partner_teacher_id' }) partnerTeacher: PartnerTeacher;
  @Column({ name: 'subject_id', nullable: true, type: 'uuid' }) subjectId: string | null;
  @ManyToOne(() => Subject, { nullable: true, onDelete: 'SET NULL' }) @JoinColumn({ name: 'subject_id' }) subject: Subject | null;
  @Column({ name: 'class_date', type: 'date' }) classDate: string;
  // snapshot do value_per_class no momento do lançamento — reajuste posterior no parceiro não pode mudar histórico
  @Column({ type: 'numeric', precision: 10, scale: 2, transformer: decimalTransformer }) value: number;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @Column({ name: 'registered_by_id' }) registeredById: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'registered_by_id' }) registeredBy: User;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
