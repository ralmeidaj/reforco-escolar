import { MigrationInterface, QueryRunner } from 'typeorm';

export class SessionSubjectNullable1716700000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE sessions ALTER COLUMN subject_id DROP NOT NULL`);
    await runner.query(`
      ALTER TABLE sessions
        DROP CONSTRAINT IF EXISTS "FK_sessions_subject_id",
        DROP CONSTRAINT IF EXISTS "sessions_subject_id_fkey"
    `);
    await runner.query(`
      ALTER TABLE sessions
        ADD CONSTRAINT "sessions_subject_id_fkey"
        FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DELETE FROM sessions WHERE subject_id IS NULL`);
    await runner.query(`ALTER TABLE sessions ALTER COLUMN subject_id SET NOT NULL`);
  }
}
