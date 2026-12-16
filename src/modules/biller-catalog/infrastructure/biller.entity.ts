import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BillerServiceEntity } from './biller-service.entity';

@Entity('biller')
export class BillerEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'biller_id' })
  id: string;

  @Column({ name: 'name', type: 'varchar' })
  name: string;

  @Column({ name: 'protocol', type: 'varchar' })
  protocol: string;

  @Column({ name: 'active', type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => BillerServiceEntity, (s) => s.biller)
  services: BillerServiceEntity[];
}
