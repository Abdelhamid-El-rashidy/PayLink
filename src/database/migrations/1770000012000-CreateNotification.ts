import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotification1770000012000 implements MigrationInterface {
  name = 'CreateNotification1770000012000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notification" (
        "notification_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "payment_ref" character varying,
        "event_type" character varying NOT NULL,
        "channel" character varying NOT NULL,
        "recipient" character varying NOT NULL,
        "subject" character varying NOT NULL,
        "body" text NOT NULL,
        "state" character varying NOT NULL DEFAULT 'PENDING',
        "retry_count" integer NOT NULL DEFAULT 0,
        "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "locked_until" TIMESTAMP WITH TIME ZONE,
        "last_error" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "delivered_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_notification" PRIMARY KEY ("notification_id"),
        CONSTRAINT "UQ_notification_payment_event_channel" UNIQUE ("payment_ref", "event_type", "channel")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_notification_account" ON "notification" ("account_id", "created_at")`,
    );
    await queryRunner.query(`
      CREATE INDEX "IDX_notification_due" ON "notification" ("next_attempt_at")
      WHERE "state" = 'PENDING'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notification"`);
  }
}
