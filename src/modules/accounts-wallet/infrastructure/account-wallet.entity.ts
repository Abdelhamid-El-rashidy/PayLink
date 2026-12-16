import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { AccountType, VerificationLevel } from '../domain/enums';

@Entity({ name: 'account' })
export class AccountEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'account_id' })
  id: string;

  @Column({
    name: 'account_type',
    type: 'enum',
    enum: AccountType,
    enumName: 'account_type_enum',
  })
  type: AccountType;

  @Column({
    name: 'verification_level',
    type: 'enum',
    enum: VerificationLevel,
    enumName: 'verification_level_enum',
    default: VerificationLevel.BASIC,
  })
  verificationLevel: VerificationLevel;

  @Column({ type: 'boolean', default: false })
  blocked: boolean;

  @Column({ name: 'blocked_until', type: 'timestamptz', nullable: true })
  blockedUntil: Date | null;

  @Column({ name: 'full_name', type: 'varchar', length: 200 })
  fullName: string;

  @Column({ type: 'varchar', length: 32, unique: true })
  phone: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  email: string | null;

  @Column({ name: 'shop_name', type: 'varchar', length: 200, nullable: true })
  shopName: string | null;

  @Column({
    name: 'terminal_code',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  terminalCode: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'wallet' })
export class WalletEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'wallet_id' })
  id: string;

  @Column({ name: 'account_id', type: 'uuid', unique: true })
  accountId: string;

  @OneToOne(() => AccountEntity)
  @JoinColumn({ name: 'account_id', referencedColumnName: 'id' })
  account: AccountEntity;

  @Column({ type: 'varchar', length: 3, default: 'EGP' })
  currency: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
