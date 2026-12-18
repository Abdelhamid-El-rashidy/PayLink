import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePaymentStateHistory1770000015000 implements MigrationInterface {
  name = 'CreatePaymentStateHistory1770000015000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payment_state_history" (
        "history_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid NOT NULL,
        "from_state" character varying(16),
        "to_state" character varying(16) NOT NULL,
        "reason" character varying(255),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_payment_state_history" PRIMARY KEY ("history_id"),
        CONSTRAINT "fk_payment_state_history_payment" FOREIGN KEY ("payment_id") REFERENCES "payment"("payment_id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_payment_state_history_payment" ON "payment_state_history" ("payment_id", "created_at")`,
    );
    await queryRunner.query(
      `INSERT INTO "payment_state_history" ("payment_id", "from_state", "to_state", "created_at") SELECT "payment_id", NULL, "state", "created_at" FROM "payment"`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "payment_state_history"');
  }
}
