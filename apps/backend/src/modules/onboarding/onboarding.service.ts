import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnboardingVideo } from './onboarding-video.entity';
import { CreateOnboardingVideoDto } from './dto/create-onboarding-video.dto';
import { UpdateOnboardingVideoDto } from './dto/update-onboarding-video.dto';

// Normaliza URLs comuns de YouTube/Vimeo para o formato de embed —
// sem isso, um link colado como "watch?v=" ou "youtu.be/" não toca no <iframe>.
function normalizeVideoUrl(url: string): string {
  const youtubeWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
  if (youtubeWatch) return `https://www.youtube.com/embed/${youtubeWatch[1]}`;

  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;

  return url;
}

@Injectable()
export class OnboardingService {
  constructor(
    @InjectRepository(OnboardingVideo) private readonly repo: Repository<OnboardingVideo>,
  ) {}

  async findActive(): Promise<OnboardingVideo[]> {
    return this.repo.find({ where: { active: true }, order: { displayOrder: 'ASC' } });
  }

  async findAll(): Promise<OnboardingVideo[]> {
    return this.repo.find({ order: { displayOrder: 'ASC' } });
  }

  async create(dto: CreateOnboardingVideoDto): Promise<OnboardingVideo> {
    const video = this.repo.create({
      title: dto.title,
      description: dto.description ?? null,
      videoUrl: normalizeVideoUrl(dto.videoUrl),
      displayOrder: dto.displayOrder ?? 0,
    });
    return this.repo.save(video);
  }

  async update(id: string, dto: UpdateOnboardingVideoDto): Promise<OnboardingVideo> {
    const video = await this.repo.findOne({ where: { id } });
    if (!video) throw new NotFoundException('Vídeo não encontrado');
    if (dto.title !== undefined) video.title = dto.title;
    if (dto.description !== undefined) video.description = dto.description;
    if (dto.videoUrl !== undefined) video.videoUrl = normalizeVideoUrl(dto.videoUrl);
    if (dto.displayOrder !== undefined) video.displayOrder = dto.displayOrder;
    if (dto.active !== undefined) video.active = dto.active;
    return this.repo.save(video);
  }

  async remove(id: string): Promise<void> {
    const video = await this.repo.findOne({ where: { id } });
    if (!video) throw new NotFoundException('Vídeo não encontrado');
    await this.repo.remove(video);
  }
}
