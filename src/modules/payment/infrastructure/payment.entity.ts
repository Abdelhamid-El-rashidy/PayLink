import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Money } from '../../../common/domain/money';
import { moneyTransformer } from '../../../common/infrastructure/money.transformer';
import { PaymentState } from '../domain/payment-state';

@Entity('payment')
export class PaymentEntity {
  @PrimaryColumn({ name: 'payment_id', type: 'uuid' })
  id: string;

  @Column({ name: 'payment_ref', type: 'varchar', length: 64, unique: true })
  paymentRef: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 128 })
  idempotencyKey: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @Column({ name: 'agent_account_id', type: 'uuid', nullable: true })
  agentAccountId: string | null;

  @Column({ name: 'biller_id', type: 'uuid' })
  billerId: string;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @Column({ name: 'subscriber_ref', type: 'varchar', length: 64 })
  subscriberRef: string;

  @Column({ name: 'state', type: 'varchar', length: 16 })
  state: PaymentState;

  @Column({
    name: 'bill_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  billAmount: Money;

  @Column({
    name: 'service_fee',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  serviceFee: Money;

  @Column({
    name: 'total_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  totalAmount: Money;

  @Column({
    name: 'failure_reason',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  failureReason: string | null;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retryCount: number;

  @Column({ name: 'next_retry_at', type: 'timestamptz', nullable: true })
  nextRetryAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
