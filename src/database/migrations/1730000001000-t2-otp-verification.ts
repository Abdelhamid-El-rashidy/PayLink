import { MigrationInterface, QueryRunner } from 'typeorm';

export class T2OtpVerification1730000001000 implements MigrationInterface {
  name = 'T2OtpVerification1730000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "otp_verification" (
        "otp_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "code_hash" character varying(100) NOT NULL,
        "expires_at" TIMESTAMPTZ NOT NULL,
        "consumed_at" TIMESTAMPTZ,
        "attempts" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_otp_verification" PRIMARY KEY ("otp_id"),
        CONSTRAINT "fk_otp_verification_account" FOREIGN KEY ("account_id") REFERENCES "account"("account_id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_otp_verification_account_id" ON "otp_verification" ("account_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_otp_verification_expires_at" ON "otp_verification" ("expires_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_otp_verification_expires_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_otp_verification_account_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "otp_verification"`);
  }
}
