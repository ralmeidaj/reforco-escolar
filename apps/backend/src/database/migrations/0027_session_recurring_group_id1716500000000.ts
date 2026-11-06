import { MigrationInterface, QueryRunner } from 'typeorm';

export class SessionRecurringGroupId1716500000000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE sessions ADD COLUMN IF NOT EXISTS recurring_group_id UUID
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE sessions DROP COLUMN IF EXISTS recurring_group_id`);
  }
}
