import { MigrationInterface, QueryRunner } from 'typeorm';

const FEE_ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';

export class CreateSystemFeeWallet1770000014000 implements MigrationInterface {
  name = 'CreateSystemFeeWallet1770000014000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "account" ("account_id", "account_type", "verification_level", "blocked", "blocked_until", "full_name", "phone", "email", "shop_name", "terminal_code", "created_at")
       VALUES ($1, 'AGENT', 'VERIFIED', false, null, 'PayLink Fee Income', '+200000000000', null, null, null, now())
       ON CONFLICT ("account_id") DO NOTHING`,
      [FEE_ACCOUNT_ID],
    );
    await queryRunner.query(
      `INSERT INTO "wallet" ("account_id", "currency", "created_at")
       VALUES ($1, 'EGP', now())
       ON CONFLICT ("account_id") DO NOTHING`,
      [FEE_ACCOUNT_ID],
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DELETE FROM "wallet" WHERE "account_id" = $1', [
      FEE_ACCOUNT_ID,
    ]);
    await queryRunner.query('DELETE FROM "account" WHERE "account_id" = $1', [
      FEE_ACCOUNT_ID,
    ]);
  }
}
