import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BillerServiceEntity } from './biller-service.entity';

@Entity('biller_service_field')
export class BillerServiceFieldEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'field_id' })
  id: string;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @ManyToOne(() => BillerServiceEntity, (s) => s.fields, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  service: BillerServiceEntity;

  @Column({ name: 'key', type: 'varchar' })
  key: string;

  @Column({ name: 'label', type: 'varchar' })
  label: string;

  @Column({ name: 'field_type', type: 'varchar', default: 'text' })
  fieldType: string;

  @Column({ name: 'required', type: 'boolean', default: true })
  required: boolean;

  @Column({ name: 'pattern', type: 'varchar', nullable: true })
  pattern: string | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}
