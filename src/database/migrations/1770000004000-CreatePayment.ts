import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePayment1770000004000 implements MigrationInterface {
  name = 'CreatePayment1770000004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payment" (
        "payment_id" uuid NOT NULL,
        "payment_ref" character varying(64) NOT NULL,
        "idempotency_key" character varying(128) NOT NULL,
        "account_id" uuid NOT NULL,
        "agent_account_id" uuid,
        "biller_id" uuid NOT NULL,
        "service_id" uuid NOT NULL,
        "subscriber_ref" character varying(64) NOT NULL,
        "state" character varying(16) NOT NULL,
        "bill_amount" numeric(18,2) NOT NULL,
        "service_fee" numeric(18,2) NOT NULL,
        "total_amount" numeric(18,2) NOT NULL,
        "failure_reason" character varying(255),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_payment" PRIMARY KEY ("payment_id"),
        CONSTRAINT "uq_payment_ref" UNIQUE ("payment_ref"),
        CONSTRAINT "fk_payment_account" FOREIGN KEY ("account_id") REFERENCES "account"("account_id"),
        CONSTRAINT "fk_payment_agent_account" FOREIGN KEY ("agent_account_id") REFERENCES "account"("account_id"),
        CONSTRAINT "fk_payment_biller" FOREIGN KEY ("biller_id") REFERENCES "biller"("biller_id"),
        CONSTRAINT "fk_payment_service" FOREIGN KEY ("service_id") REFERENCES "biller_service"("service_id"),
        CONSTRAINT "chk_payment_state" CHECK ("state" IN ('INITIATED', 'FUNDS_HELD', 'SENT_TO_BILLER', 'COMPLETED', 'FAILED', 'UNKNOWN', 'REJECTED', 'REFUNDED')),
        CONSTRAINT "chk_payment_total_amount" CHECK ("total_amount" = "bill_amount" + "service_fee"),
        CONSTRAINT "chk_payment_amounts" CHECK ("bill_amount" > 0 AND "service_fee" >= 0)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_payment_account_created" ON "payment" ("account_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_state" ON "payment" ("state")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_biller" ON "payment" ("biller_id")`,
    );

    await queryRunner.query(`
      ALTER TABLE "idempotency_record"
        ADD CONSTRAINT "fk_idempotency_payment"
        FOREIGN KEY ("payment_id") REFERENCES "payment"("payment_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "idempotency_record" DROP CONSTRAINT IF EXISTS "fk_idempotency_payment"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_payment_biller"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_payment_state"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_payment_account_created"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "payment"`);
  }
}
