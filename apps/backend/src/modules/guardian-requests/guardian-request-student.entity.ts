import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../auth/user.entity';
import { GuardianRequest } from './guardian-request.entity';

@Entity('guardian_request_students')
export class GuardianRequestStudent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'guardian_request_id' }) guardianRequestId: string;
  @ManyToOne(() => GuardianRequest, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'guardian_request_id' }) guardianRequest: GuardianRequest;
  @Column({ name: 'student_id' }) studentId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'student_id' }) student: User;
}
