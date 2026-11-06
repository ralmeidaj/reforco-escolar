import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { OnboardingService } from './onboarding.service';
import { OnboardingVideo } from './onboarding-video.entity';

const makeRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn((dto) => dto),
  remove: jest.fn(),
});

describe('OnboardingService', () => {
  let service: OnboardingService;
  let repo: ReturnType<typeof makeRepo>;

  beforeEach(async () => {
    repo = makeRepo();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OnboardingService,
        { provide: getRepositoryToken(OnboardingVideo), useValue: repo },
      ],
    }).compile();
    service = module.get<OnboardingService>(OnboardingService);
  });

  describe('findActive', () => {
    it('lista só vídeos ativos ordenados', async () => {
      repo.find.mockResolvedValue([]);
      await service.findActive();
      expect(repo.find).toHaveBeenCalledWith({ where: { active: true }, order: { displayOrder: 'ASC' } });
    });
  });

  describe('create', () => {
    it('normaliza URL de watch do YouTube para embed', async () => {
      repo.save.mockImplementation((v: any) => Promise.resolve({ id: 'v-1', ...v }));
      const result = await service.create({ title: 'Intro', videoUrl: 'https://youtube.com/watch?v=ABC123' });
      expect(result.videoUrl).toBe('https://www.youtube.com/embed/ABC123');
    });

    it('normaliza URL curta youtu.be para embed', async () => {
      repo.save.mockImplementation((v: any) => Promise.resolve(v));
      const result = await service.create({ title: 'Intro', videoUrl: 'https://youtu.be/XYZ789' });
      expect(result.videoUrl).toBe('https://www.youtube.com/embed/XYZ789');
    });

    it('normaliza URL do Vimeo para player embed', async () => {
      repo.save.mockImplementation((v: any) => Promise.resolve(v));
      const result = await service.create({ title: 'Intro', videoUrl: 'https://vimeo.com/123456' });
      expect(result.videoUrl).toBe('https://player.vimeo.com/video/123456');
    });

    it('mantém URL já em formato de embed', async () => {
      repo.save.mockImplementation((v: any) => Promise.resolve(v));
      const result = await service.create({ title: 'Intro', videoUrl: 'https://www.youtube.com/embed/ABC123' });
      expect(result.videoUrl).toBe('https://www.youtube.com/embed/ABC123');
    });
  });

  describe('update', () => {
    it('lança NotFoundException quando o vídeo não existe', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.update('ghost', { title: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('atualiza só os campos informados', async () => {
      const existing = { id: 'v-1', title: 'Old', description: null, videoUrl: 'u', displayOrder: 0, active: true };
      repo.findOne.mockResolvedValue(existing);
      repo.save.mockImplementation((v: any) => Promise.resolve(v));
      const result = await service.update('v-1', { active: false });
      expect(result.title).toBe('Old');
      expect(result.active).toBe(false);
    });
  });

  describe('remove', () => {
    it('remove vídeo existente', async () => {
      const video = { id: 'v-1' };
      repo.findOne.mockResolvedValue(video);
      await service.remove('v-1');
      expect(repo.remove).toHaveBeenCalledWith(video);
    });

    it('lança NotFoundException quando não encontrado', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.remove('ghost')).rejects.toThrow(NotFoundException);
    });
  });
});
