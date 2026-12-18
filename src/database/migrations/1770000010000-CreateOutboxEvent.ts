import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOutboxEvent1770000010000 implements MigrationInterface {
  name = 'CreateOutboxEvent1770000010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "outbox_event" (
        "event_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "event_type" character varying NOT NULL,
        "aggregate_ref" character varying NOT NULL,
        "payload" jsonb NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "locked_until" TIMESTAMP WITH TIME ZONE,
        "attempts" integer NOT NULL DEFAULT 0,
        "last_error" text,
        "sent_at" TIMESTAMP WITH TIME ZONE,
        "dead_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_outbox_event" PRIMARY KEY ("event_id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_outbox_event_pending" ON "outbox_event" ("next_attempt_at")
      WHERE "sent_at" IS NULL AND "dead_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_outbox_event_pending"`);
    await queryRunner.query(`DROP TABLE "outbox_event"`);
  }
}
