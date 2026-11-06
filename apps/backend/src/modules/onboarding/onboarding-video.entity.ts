import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
} from 'typeorm';

// Único conteúdo do sistema sem tenant_id: lista global de vídeos de onboarding,
// igual para todos os tenants, gerenciada só pelo super_admin.
@Entity('onboarding_videos')
export class OnboardingVideo {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() title: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ name: 'video_url' }) videoUrl: string;
  @Column({ name: 'display_order', default: 0 }) displayOrder: number;
  @Column({ default: true }) active: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
