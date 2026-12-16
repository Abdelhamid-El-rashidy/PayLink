import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFeeConfigAndLimits1770000002000 implements MigrationInterface {
  name = 'CreateFeeConfigAndLimits1770000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "fee_rule" (
        "rule_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "biller_id" uuid,
        "service_type" character varying NOT NULL,
        "kind" character varying NOT NULL,
        "fixed_amount" numeric(18,2),
        "rate_percent" character varying,
        "min_fee" numeric(18,2),
        "tiers_json" jsonb,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_fee_rule" PRIMARY KEY ("rule_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "promotion" (
        "promotion_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "biller_id" uuid NOT NULL,
        "start_date" date NOT NULL,
        "end_date" date NOT NULL,
        "fee_override" numeric(18,2) NOT NULL DEFAULT 0,
        "active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_promotion" PRIMARY KEY ("promotion_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "system_limit" (
        "key" character varying NOT NULL,
        "value" character varying NOT NULL,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_system_limit" PRIMARY KEY ("key")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "system_limit"`);
    await queryRunner.query(`DROP TABLE "promotion"`);
    await queryRunner.query(`DROP TABLE "fee_rule"`);
  }
}
