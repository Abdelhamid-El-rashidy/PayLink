import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBillerCatalog1770000001000 implements MigrationInterface {
  name = 'CreateBillerCatalog1770000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "biller" (
        "biller_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" character varying NOT NULL,
        "protocol" character varying NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_biller" PRIMARY KEY ("biller_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "biller_service" (
        "service_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "biller_id" uuid NOT NULL,
        "service_type" character varying NOT NULL,
        "name" character varying NOT NULL,
        "subscriber_label" character varying,
        "min_amount" numeric(18,2) NOT NULL,
        "max_amount" numeric(18,2) NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_biller_service" PRIMARY KEY ("service_id"),
        CONSTRAINT "FK_biller_service_biller" FOREIGN KEY ("biller_id") REFERENCES "biller"("biller_id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "biller_service_field" (
        "field_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "service_id" uuid NOT NULL,
        "key" character varying NOT NULL,
        "label" character varying NOT NULL,
        "field_type" character varying NOT NULL DEFAULT 'text',
        "required" boolean NOT NULL DEFAULT true,
        "pattern" character varying,
        "sort_order" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_biller_service_field" PRIMARY KEY ("field_id"),
        CONSTRAINT "FK_biller_service_field_service" FOREIGN KEY ("service_id") REFERENCES "biller_service"("service_id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "biller_service_field"`);
    await queryRunner.query(`DROP TABLE "biller_service"`);
    await queryRunner.query(`DROP TABLE "biller"`);
  }
}
