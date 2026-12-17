import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBillerServiceFieldUniqueKey1770000005000 implements MigrationInterface {
  name = 'AddBillerServiceFieldUniqueKey1770000005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_biller_service_field_service_key"
      ON "biller_service_field" ("service_id", "key")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_biller_service_field_service_key"`);
  }
}
