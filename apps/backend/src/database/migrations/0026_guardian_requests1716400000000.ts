import { MigrationInterface, QueryRunner } from 'typeorm';

export class GuardianRequests1716400000000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE guardian_requests (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id         UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name              VARCHAR NOT NULL,
        email             VARCHAR NOT NULL,
        password_hash     VARCHAR NOT NULL,
        status            VARCHAR NOT NULL DEFAULT 'pending',
        rejection_reason  TEXT,
        reviewed_by_id    UUID REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at       TIMESTAMPTZ,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    // Permite reenvio após rejeição, mas no máximo 1 solicitação pendente por e-mail/tenant
    await qr.query(`
      CREATE UNIQUE INDEX "IDX_guardian_requests_pending_email"
        ON guardian_requests (tenant_id, email)
        WHERE status = 'pending'
    `);

    await qr.query(`
      CREATE TABLE guardian_request_students (
        id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        guardian_request_id  UUID NOT NULL REFERENCES guardian_requests(id) ON DELETE CASCADE,
        student_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    await qr.query(`
      CREATE INDEX "IDX_guardian_request_students_request" ON guardian_request_students (guardian_request_id)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS guardian_request_students`);
    await qr.query(`DROP TABLE IF EXISTS guardian_requests`);
  }
}
