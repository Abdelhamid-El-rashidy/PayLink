import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('biller_request')
export class BillerRequestEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'request_id' })
  id: string;

  @Column({ name: 'payment_ref', type: 'varchar', nullable: true })
  paymentRef: string | null;

  @Column({ name: 'biller_code', type: 'varchar' })
  billerCode: string;

  @Column({ name: 'request_type', type: 'varchar' })
  requestType: string;

  @Column({ name: 'outcome', type: 'varchar' })
  outcome: string;

  @Column({ name: 'duration_ms', type: 'int' })
  durationMs: number;

  @Column({ name: 'error', type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
