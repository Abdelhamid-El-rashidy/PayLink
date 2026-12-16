import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_limit')
export class SystemLimitEntity {
  @PrimaryColumn({ name: 'key', type: 'varchar' })
  key: string;

  @Column({ name: 'value', type: 'varchar' })
  value: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
