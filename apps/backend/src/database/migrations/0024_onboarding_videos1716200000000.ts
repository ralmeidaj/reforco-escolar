import { MigrationInterface, QueryRunner } from 'typeorm';

export class OnboardingVideos1716200000000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE onboarding_videos (
        id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title          VARCHAR NOT NULL,
        description    TEXT,
        video_url      VARCHAR NOT NULL,
        display_order  INT NOT NULL DEFAULT 0,
        active         BOOLEAN NOT NULL DEFAULT true,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS onboarding_videos`);
  }
}
