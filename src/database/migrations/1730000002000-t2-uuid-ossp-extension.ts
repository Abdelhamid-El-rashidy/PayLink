import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * T1 enabled pgcrypto (gen_random_uuid); later migrations use uuid_generate_v4
 * for audit/biller/config rows. Enable uuid-ossp before those tables are created.
 */
export class T2UuidOsspExtension1730000002000 implements MigrationInterface {
  name = 'T2UuidOsspExtension1730000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
  }

  public async down(): Promise<void> {
    // Kept intentionally: other modules rely on this extension.
  }
}
