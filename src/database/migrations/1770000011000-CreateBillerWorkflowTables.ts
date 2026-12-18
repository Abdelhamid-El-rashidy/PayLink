import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBillerWorkflowTables1770000011000 implements MigrationInterface {
  name = 'CreateBillerWorkflowTables1770000011000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "biller_request" (
        "request_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_ref" character varying,
        "biller_code" character varying NOT NULL,
        "request_type" character varying NOT NULL,
        "outcome" character varying NOT NULL,
        "duration_ms" integer NOT NULL,
        "error" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_biller_request" PRIMARY KEY ("request_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_biller_request_payment_ref" ON "biller_request" ("payment_ref")`,
    );
    await queryRunner.query(`
      CREATE TABLE "requery_attempt" (
        "attempt_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_ref" character varying NOT NULL,
        "attempt_no" integer NOT NULL,
        "scheduled_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "status" character varying NOT NULL DEFAULT 'PENDING',
        "outcome" character varying,
        "executed_at" TIMESTAMP WITH TIME ZONE,
        "locked_until" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_requery_attempt" PRIMARY KEY ("attempt_id"),
        CONSTRAINT "UQ_requery_attempt_payment_no" UNIQUE ("payment_ref", "attempt_no")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_requery_attempt_due" ON "requery_attempt" ("scheduled_at")
      WHERE "status" = 'PENDING'
    `);
    await queryRunner.query(`
      CREATE TABLE "biller_callback" (
        "callback_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_code" character varying NOT NULL,
        "external_ref" character varying NOT NULL,
        "result" character varying NOT NULL,
        "raw_payload" jsonb NOT NULL,
        "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "is_duplicate" boolean NOT NULL DEFAULT false,
        "resolution" character varying NOT NULL,
        CONSTRAINT "PK_biller_callback" PRIMARY KEY ("callback_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_biller_callback_external_ref" ON "biller_callback" ("external_ref")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "biller_callback"`);
    await queryRunner.query(`DROP TABLE "requery_attempt"`);
    await queryRunner.query(`DROP TABLE "biller_request"`);
  }
}
