import { MigrationInterface, QueryRunner } from 'typeorm';

export class StudentAnnualReports1716600000000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE student_annual_reports (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id    UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        student_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        author_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        year         SMALLINT NOT NULL,
        content      TEXT NOT NULL,
        created_at   TIMESTAMP NOT NULL DEFAULT now()
      )
    `);

    await qr.query(`
      CREATE INDEX "IDX_student_annual_reports_tenant_student" ON student_annual_reports (tenant_id, student_id)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS student_annual_reports`);
  }
}
