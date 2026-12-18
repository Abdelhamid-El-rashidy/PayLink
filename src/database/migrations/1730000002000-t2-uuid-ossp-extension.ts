import { MigrationInterface } from 'typeorm';

/** PostgreSQL 13+ provides gen_random_uuid() without an extension. */
export class T2UuidOsspExtension1730000002000 implements MigrationInterface {
  name = 'T2UuidOsspExtension1730000002000';

  public async up(): Promise<void> {}

  public async down(): Promise<void> {
    // UUID generation is built into supported PostgreSQL versions.
  }
}
