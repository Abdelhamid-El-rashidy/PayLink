import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPaymentRetryColumns1770000005000 implements MigrationInterface {
  name = 'AddPaymentRetryColumns1770000005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payment"
        ADD "retry_count" integer NOT NULL DEFAULT 0,
        ADD "next_retry_at" TIMESTAMP WITH TIME ZONE
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_payment_unknown_retry" ON "payment" ("next_retry_at") WHERE "state" = 'UNKNOWN'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_payment_unknown_retry"`);
    await queryRunner.query(`
      ALTER TABLE "payment"
        DROP COLUMN IF EXISTS "next_retry_at",
        DROP COLUMN IF EXISTS "retry_count"
    `);
  }
}
