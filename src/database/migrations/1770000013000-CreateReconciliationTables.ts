import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReconciliationTables1770000013000 implements MigrationInterface {
  name = 'CreateReconciliationTables1770000013000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "settlement_file" (
        "file_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_code" character varying NOT NULL,
        "settlement_date" date NOT NULL,
        "status" character varying NOT NULL DEFAULT 'IMPORTED',
        "entry_count" integer NOT NULL DEFAULT 0,
        "imported_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_settlement_file" PRIMARY KEY ("file_id"),
        CONSTRAINT "UQ_settlement_file_biller_date" UNIQUE ("biller_code", "settlement_date")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "settlement_entry" (
        "entry_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "file_id" uuid NOT NULL,
        "payment_ref" character varying NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "paid_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_settlement_entry" PRIMARY KEY ("entry_id"),
        CONSTRAINT "FK_settlement_entry_file" FOREIGN KEY ("file_id") REFERENCES "settlement_file" ("file_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_settlement_entry_file" ON "settlement_entry" ("file_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE "reconciliation_difference" (
        "diff_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "file_id" uuid NOT NULL,
        "biller_code" character varying NOT NULL,
        "settlement_date" date NOT NULL,
        "payment_ref" character varying NOT NULL,
        "difference_type" character varying NOT NULL,
        "paylink_state" character varying,
        "paylink_amount" numeric(18,2),
        "biller_amount" numeric(18,2),
        "review_status" character varying NOT NULL DEFAULT 'OPEN',
        "note" text,
        "reviewed_by" character varying,
        "reviewed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_reconciliation_difference" PRIMARY KEY ("diff_id"),
        CONSTRAINT "FK_reconciliation_difference_file" FOREIGN KEY ("file_id") REFERENCES "settlement_file" ("file_id"),
        CONSTRAINT "UQ_reconciliation_difference" UNIQUE ("file_id", "payment_ref", "difference_type")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_reconciliation_difference_review" ON "reconciliation_difference" ("review_status", "settlement_date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "reconciliation_difference"`);
    await queryRunner.query(`DROP TABLE "settlement_entry"`);
    await queryRunner.query(`DROP TABLE "settlement_file"`);
  }
}
