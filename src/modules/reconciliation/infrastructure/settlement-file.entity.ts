import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('settlement_file')
export class SettlementFileEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'file_id' })
  id: string;

  @Column({ name: 'biller_code', type: 'varchar' })
  billerCode: string;

  @Column({ name: 'settlement_date', type: 'date' })
  settlementDate: string;

  @Column({ name: 'status', type: 'varchar', default: 'IMPORTED' })
  status: string;

  @Column({ name: 'entry_count', type: 'int', default: 0 })
  entryCount: number;

  @CreateDateColumn({ name: 'imported_at', type: 'timestamptz' })
  importedAt: Date;
}
