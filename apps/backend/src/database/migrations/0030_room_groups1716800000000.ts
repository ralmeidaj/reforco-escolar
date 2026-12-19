import { MigrationInterface, QueryRunner } from 'typeorm';

export class RoomGroups1716800000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE room_groups (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        CONSTRAINT "UQ_room_groups" UNIQUE (tenant_id, room_id, group_id)
      )
    `);

    // migra o vínculo único existente (rooms.fixed_group_id) — a coluna permanece
    // como legado, só deixa de ser a única fonte de verdade
    await runner.query(`
      INSERT INTO room_groups (tenant_id, room_id, group_id)
      SELECT tenant_id, id, fixed_group_id
      FROM rooms
      WHERE fixed_group_id IS NOT NULL
    `);

    await runner.query(`
      CREATE INDEX "IDX_room_groups_tenant_room" ON room_groups (tenant_id, room_id)
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS room_groups`);
  }
}
