import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('settlement_entry')
export class SettlementEntryEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'entry_id' })
  id: string;

  @Column({ name: 'file_id', type: 'uuid' })
  fileId: string;

  @Column({ name: 'payment_ref', type: 'varchar' })
  paymentRef: string;

  @Column({ name: 'amount', type: 'numeric', precision: 18, scale: 2 })
  amount: string;

  @Column({ name: 'paid_at', type: 'timestamptz' })
  paidAt: Date;
}
