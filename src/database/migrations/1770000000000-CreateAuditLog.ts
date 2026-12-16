import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuditLog1770000000000 implements MigrationInterface {
  name = 'CreateAuditLog1770000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "audit_log" (
        "audit_log_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "actor_id" character varying NOT NULL,
        "actor_role" character varying NOT NULL,
        "action" character varying NOT NULL,
        "entity_type" character varying NOT NULL,
        "entity_id" character varying NOT NULL,
        "old_value" jsonb,
        "new_value" jsonb,
        "reason" character varying,
        "reference_id" character varying,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_log" PRIMARY KEY ("audit_log_id")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "audit_log"`);
  }
}
