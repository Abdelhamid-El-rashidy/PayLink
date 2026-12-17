import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * T3 follow-up: back the advisory lock with a database-level uniqueness guard (NFR-1).
 * `expires_at` is part of the key so a key may be reused after its 24h lifetime.
 */
export class T3TopUpIdempotencyIndex1770000004000 implements MigrationInterface {
  name = 'T3TopUpIdempotencyIndex1770000004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_top_up_idempotency"
        ON "top_up" ("account_id", "idempotency_key", "expires_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_top_up_idempotency"`);
  }
}
