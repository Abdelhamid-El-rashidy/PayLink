import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Role } from '../domain/role.enum';

@Entity({ name: 'credential' })
export class CredentialEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'credential_id' })
  id: string;

  @Column({ type: 'varchar', length: 32, unique: true })
  phone: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 100 })
  passwordHash: string;

  @Column({ type: 'enum', enum: Role, enumName: 'role_enum' })
  role: Role;

  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
