import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('biller_callback')
export class BillerCallbackEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'callback_id' })
  id: string;

  @Column({ name: 'biller_code', type: 'varchar' })
  billerCode: string;

  @Column({ name: 'external_ref', type: 'varchar' })
  externalRef: string;

  @Column({ name: 'result', type: 'varchar' })
  result: string;

  @Column({ name: 'raw_payload', type: 'jsonb' })
  rawPayload: unknown;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;

  @Column({ name: 'is_duplicate', type: 'boolean', default: false })
  isDuplicate: boolean;

  @Column({ name: 'resolution', type: 'varchar' })
  resolution: string;
}
