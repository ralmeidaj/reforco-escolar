import {
  Entity, PrimaryGeneratedColumn, Column, Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Tenant } from '../tenants/tenant.entity';
import { Subject } from '../subjects/subject.entity';
import { PartnerTeacher } from './partner-teacher.entity';

@Entity('partner_teacher_subjects')
@Index(['tenantId', 'partnerTeacherId'])
export class PartnerTeacherSubject {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @ManyToOne(() => Tenant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'tenant_id' }) tenant: Tenant;
  @Column({ name: 'partner_teacher_id' }) partnerTeacherId: string;
  @ManyToOne(() => PartnerTeacher, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'partner_teacher_id' }) partnerTeacher: PartnerTeacher;
  @Column({ name: 'subject_id' }) subjectId: string;
  @ManyToOne(() => Subject, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'subject_id' }) subject: Subject;
}
