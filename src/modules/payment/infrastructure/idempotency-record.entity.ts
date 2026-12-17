import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import { IdempotencyStatus } from '../domain/idempotency';

@Entity('idempotency_record')
export class IdempotencyRecordEntity {
  @PrimaryColumn({ name: 'record_id', type: 'uuid' })
  id: string;

  @Column({ name: 'scope', type: 'varchar', length: 64 })
  scope: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 128 })
  idempotencyKey: string;

  @Column({ name: 'request_hash', type: 'char', length: 64 })
  requestHash: string;

  @Column({ name: 'status', type: 'varchar', length: 16 })
  status: IdempotencyStatus;

  // FK to payment(payment_id) is added later by the payment migration (T10).
  @Column({ name: 'payment_id', type: 'uuid', nullable: true })
  paymentId: string | null;

  @Column({ name: 'response_snapshot', type: 'jsonb', nullable: true })
  responseSnapshot: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
