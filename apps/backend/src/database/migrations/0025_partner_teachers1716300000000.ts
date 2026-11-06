import { MigrationInterface, QueryRunner } from 'typeorm';

export class PartnerTeachers1716300000000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE partner_teachers (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name             VARCHAR NOT NULL,
        email            VARCHAR,
        phone            VARCHAR,
        notes            TEXT,
        value_per_class  NUMERIC(10,2) NOT NULL,
        active           BOOLEAN NOT NULL DEFAULT true,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await qr.query(`
      CREATE TABLE partner_teacher_subjects (
        id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id            UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        partner_teacher_id   UUID NOT NULL REFERENCES partner_teachers(id) ON DELETE CASCADE,
        subject_id           UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE
      )
    `);
    await qr.query(`
      CREATE INDEX "IDX_partner_teacher_subjects_tenant_partner" ON partner_teacher_subjects (tenant_id, partner_teacher_id)
    `);

    await qr.query(`
      CREATE TABLE partner_teacher_sessions (
        id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id            UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        partner_teacher_id   UUID NOT NULL REFERENCES partner_teachers(id) ON DELETE CASCADE,
        subject_id           UUID REFERENCES subjects(id) ON DELETE SET NULL,
        class_date           DATE NOT NULL,
        value                NUMERIC(10,2) NOT NULL,
        notes                TEXT,
        registered_by_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`
      CREATE INDEX "IDX_partner_teacher_sessions_tenant_partner" ON partner_teacher_sessions (tenant_id, partner_teacher_id)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS partner_teacher_sessions`);
    await qr.query(`DROP TABLE IF EXISTS partner_teacher_subjects`);
    await qr.query(`DROP TABLE IF EXISTS partner_teachers`);
  }
}
