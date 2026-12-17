import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIdempotencyRecord1770000003000 implements MigrationInterface {
  name = 'CreateIdempotencyRecord1770000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "idempotency_record" (
        "record_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "scope" character varying(64) NOT NULL,
        "idempotency_key" character varying(128) NOT NULL,
        "request_hash" character(64) NOT NULL,
        "status" character varying(16) NOT NULL,
        "payment_id" uuid,
        "response_snapshot" jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_idempotency_record" PRIMARY KEY ("record_id"),
        CONSTRAINT "CHK_idempotency_record_status" CHECK ("status" IN ('IN_PROGRESS', 'COMPLETED')),
        CONSTRAINT "uq_idempotency_scope_key" UNIQUE ("scope", "idempotency_key")
      )
    `);
    // payment_id has no FK yet because the payment table does not exist; the FK is added by the payment migration (T10).

    await queryRunner.query(
      `CREATE INDEX "idx_idempotency_expires_at" ON "idempotency_record" ("expires_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_idempotency_expires_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "idempotency_record" DROP CONSTRAINT IF EXISTS "uq_idempotency_scope_key"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "idempotency_record"`);
  }
}
