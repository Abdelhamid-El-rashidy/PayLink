import { MigrationInterface, QueryRunner } from 'typeorm';

/** T3: append-only ledger, per-account top-up idempotency and their audit guard. */
export class T3WalletLedger1770000003000 implements MigrationInterface {
  name = 'T3WalletLedger1770000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "ledger_entry_type_enum" AS ENUM (
        'TOP_UP', 'HOLD_PLACED', 'HOLD_CAPTURED', 'HOLD_RELEASED',
        'FEE_CREDIT', 'COMMISSION_CREDIT', 'REFUND'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "top_up_channel_enum" AS ENUM ('CARD', 'AGENT_CASH')
    `);
    await queryRunner.query(`
      CREATE TYPE "top_up_status_enum" AS ENUM ('COMPLETED', 'DECLINED')
    `);

    await queryRunner.query(`
      CREATE TABLE "ledger_entry" (
        "entry_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "wallet_id" uuid NOT NULL,
        "entry_type" "ledger_entry_type_enum" NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "reference_id" character varying(200) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_ledger_entry" PRIMARY KEY ("entry_id"),
        CONSTRAINT "ck_ledger_entry_amount_positive" CHECK ("amount" > 0),
        CONSTRAINT "fk_ledger_entry_wallet" FOREIGN KEY ("wallet_id")
          REFERENCES "wallet"("wallet_id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_ledger_entry_wallet_created_at"
        ON "ledger_entry" ("wallet_id", "created_at" DESC, "entry_id" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_ledger_entry_top_up_day"
        ON "ledger_entry" ("wallet_id", "created_at")
        WHERE "entry_type" = 'TOP_UP'
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_ledger_entry_reference_id"
        ON "ledger_entry" ("reference_id")
    `);

    await queryRunner.query(`
      CREATE TABLE "top_up" (
        "top_up_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "account_id" uuid NOT NULL,
        "wallet_id" uuid NOT NULL,
        "agent_account_id" uuid,
        "channel" "top_up_channel_enum" NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "idempotency_key" character varying(200) NOT NULL,
        "fingerprint" character varying(100) NOT NULL,
        "status" "top_up_status_enum" NOT NULL,
        "decline_reason" character varying(100),
        "ledger_entry_id" uuid,
        "response" jsonb NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "pk_top_up" PRIMARY KEY ("top_up_id"),
        CONSTRAINT "ck_top_up_amount_positive" CHECK ("amount" > 0),
        CONSTRAINT "ck_top_up_expiry" CHECK ("expires_at" > "created_at"),
        CONSTRAINT "fk_top_up_account" FOREIGN KEY ("account_id")
          REFERENCES "account"("account_id") ON DELETE RESTRICT,
        CONSTRAINT "fk_top_up_wallet" FOREIGN KEY ("wallet_id")
          REFERENCES "wallet"("wallet_id") ON DELETE RESTRICT,
        CONSTRAINT "fk_top_up_agent" FOREIGN KEY ("agent_account_id")
          REFERENCES "account"("account_id") ON DELETE SET NULL,
        CONSTRAINT "fk_top_up_entry" FOREIGN KEY ("ledger_entry_id")
          REFERENCES "ledger_entry"("entry_id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_top_up_idempotency"
        ON "top_up" ("account_id", "idempotency_key", "expires_at" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_top_up_wallet" ON "top_up" ("wallet_id")
    `);

    // CONVENTIONS §8: ledger and audit rows are append-only. Corrections are new entries.
    await queryRunner.query(`
      CREATE FUNCTION reject_append_only_change() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION '% is append-only; % is not allowed', TG_TABLE_NAME, TG_OP
          USING ERRCODE = 'integrity_constraint_violation';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_ledger_entry_append_only"
        BEFORE UPDATE OR DELETE ON "ledger_entry"
        FOR EACH ROW EXECUTE FUNCTION reject_append_only_change()
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_audit_log_append_only"
        BEFORE UPDATE OR DELETE ON "audit_log"
        FOR EACH ROW EXECUTE FUNCTION reject_append_only_change()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_audit_log_append_only" ON "audit_log"`,
    );
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_ledger_entry_append_only" ON "ledger_entry"`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS reject_append_only_change()`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "top_up"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ledger_entry"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "top_up_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "top_up_channel_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ledger_entry_type_enum"`);
  }
}
