import { MigrationInterface, QueryRunner } from 'typeorm';

export class T1AuthAccountsWallet1730000000000 implements MigrationInterface {
  name = 'T1AuthAccountsWallet1730000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
    await queryRunner.query(
      `CREATE TYPE "account_type_enum" AS ENUM ('CUSTOMER', 'AGENT')`,
    );
    await queryRunner.query(
      `CREATE TYPE "verification_level_enum" AS ENUM ('BASIC', 'VERIFIED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "role_enum" AS ENUM ('CUSTOMER', 'AGENT', 'ADMIN', 'SUPPORT')`,
    );

    await queryRunner.query(`
      CREATE TABLE "account" (
        "account_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_type" "account_type_enum" NOT NULL,
        "verification_level" "verification_level_enum" NOT NULL DEFAULT 'BASIC',
        "blocked" boolean NOT NULL DEFAULT false,
        "blocked_until" TIMESTAMPTZ,
        "full_name" character varying(200) NOT NULL,
        "phone" character varying(32) NOT NULL,
        "email" character varying(200),
        "shop_name" character varying(200),
        "terminal_code" character varying(100),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_account" PRIMARY KEY ("account_id"),
        CONSTRAINT "uq_account_phone" UNIQUE ("phone")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "wallet" (
        "wallet_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "currency" character varying(3) NOT NULL DEFAULT 'EGP',
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_wallet" PRIMARY KEY ("wallet_id"),
        CONSTRAINT "uq_wallet_account_id" UNIQUE ("account_id"),
        CONSTRAINT "fk_wallet_account" FOREIGN KEY ("account_id") REFERENCES "account"("account_id") ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "credential" (
        "credential_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "phone" character varying(32) NOT NULL,
        "password_hash" character varying(100) NOT NULL,
        "role" "role_enum" NOT NULL,
        "account_id" uuid,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_credential" PRIMARY KEY ("credential_id"),
        CONSTRAINT "uq_credential_phone" UNIQUE ("phone"),
        CONSTRAINT "fk_credential_account" FOREIGN KEY ("account_id") REFERENCES "account"("account_id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_credential_account_id" ON "credential" ("account_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_credential_account_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "credential"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "wallet"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "account"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "role_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "verification_level_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "account_type_enum"`);
  }
}
