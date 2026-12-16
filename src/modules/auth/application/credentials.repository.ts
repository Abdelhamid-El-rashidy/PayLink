import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { CredentialEntity } from '../infrastructure/credential.entity';
import { Role } from '../domain/role.enum';

export interface CreateCredentialInput {
  phone: string;
  passwordHash: string;
  role: Role;
  accountId?: string | null;
}

@Injectable()
export class CredentialsRepository {
  constructor(
    @InjectRepository(CredentialEntity)
    private readonly repo: Repository<CredentialEntity>,
  ) {}

  private em(tx?: Tx): EntityManager | Repository<CredentialEntity> {
    return tx ? tx.getRepository(CredentialEntity) : this.repo;
  }

  async findByPhone(phone: string, tx?: Tx): Promise<CredentialEntity | null> {
    const em = this.em(tx);
    return (em as any).findOne({ where: { phone } });
  }

  async findById(id: string, tx?: Tx): Promise<CredentialEntity | null> {
    const em = this.em(tx);
    return (em as any).findOne({ where: { id } });
  }

  async create(
    input: CreateCredentialInput,
    tx?: Tx,
  ): Promise<CredentialEntity> {
    const repo = tx ? tx.getRepository(CredentialEntity) : this.repo;
    const entity = repo.create({
      phone: input.phone,
      passwordHash: input.passwordHash,
      role: input.role,
      accountId: input.accountId ?? null,
    });
    return repo.save(entity);
  }
}
