import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('requery_attempt')
export class RequeryAttemptEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'attempt_id' })
  id: string;

  @Column({ name: 'payment_ref', type: 'varchar' })
  paymentRef: string;

  @Column({ name: 'attempt_no', type: 'int' })
  attemptNo: number;

  @Column({ name: 'scheduled_at', type: 'timestamptz' })
  scheduledAt: Date;

  @Column({ name: 'status', type: 'varchar', default: 'PENDING' })
  status: string;

  @Column({ name: 'outcome', type: 'varchar', nullable: true })
  outcome: string | null;

  @Column({ name: 'executed_at', type: 'timestamptz', nullable: true })
  executedAt: Date | null;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;
}
