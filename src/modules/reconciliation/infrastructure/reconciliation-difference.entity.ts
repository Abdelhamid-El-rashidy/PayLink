import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('reconciliation_difference')
export class ReconciliationDifferenceEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'diff_id' })
  id: string;

  @Column({ name: 'file_id', type: 'uuid' })
  fileId: string;

  @Column({ name: 'biller_code', type: 'varchar' })
  billerCode: string;

  @Column({ name: 'settlement_date', type: 'date' })
  settlementDate: string;

  @Column({ name: 'payment_ref', type: 'varchar' })
  paymentRef: string;

  @Column({ name: 'difference_type', type: 'varchar' })
  differenceType: string;

  @Column({ name: 'paylink_state', type: 'varchar', nullable: true })
  paylinkState: string | null;

  @Column({
    name: 'paylink_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    nullable: true,
  })
  paylinkAmount: string | null;

  @Column({
    name: 'biller_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    nullable: true,
  })
  billerAmount: string | null;

  @Column({ name: 'review_status', type: 'varchar', default: 'OPEN' })
  reviewStatus: string;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'reviewed_by', type: 'varchar', nullable: true })
  reviewedBy: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;
}
