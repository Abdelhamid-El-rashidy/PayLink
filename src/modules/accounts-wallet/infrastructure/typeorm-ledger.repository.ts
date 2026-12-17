import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundError } from '../../../common/domain/errors';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { LedgerEntryType } from '../domain/enums';
import { NormalizedPage } from '../domain/pagination';
import {
  CairoDay,
  LedgerEntryRecord,
  LedgerInsertInput,
  LedgerPage,
  LedgerRepository,
} from '../application/ledger.repository';
import { LedgerEntryEntity } from './ledger-entry.entity';

function toRecord(entity: LedgerEntryEntity): LedgerEntryRecord {
  return {
    id: entity.id,
    walletId: entity.walletId,
    type: entity.type,
    amount: entity.amount,
    referenceId: entity.referenceId,
    createdAt: entity.createdAt,
  };
}

@Injectable()
export class TypeOrmLedgerRepository extends LedgerRepository {
  constructor(
    @InjectRepository(LedgerEntryEntity)
    private readonly entries: Repository<LedgerEntryEntity>,
  ) {
    super();
  }

  async lockWallet(walletId: string, tx: Tx): Promise<void> {
    const rows = await tx.query(
      'SELECT wallet_id FROM wallet WHERE wallet_id = $1 FOR UPDATE',
      [walletId],
    );
    if (rows.length === 0) throw new NotFoundError('Wallet not found');
  }

  async findInputs(walletId: string, tx: Tx) {
    const rows = await tx.getRepository(LedgerEntryEntity).find({
      where: { walletId },
      select: ['type', 'amount', 'createdAt', 'id'],
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return rows.map((row) => ({ type: row.type, amount: row.amount }));
  }

  async findTopUpsInDay(walletId: string, day: CairoDay, tx: Tx) {
    const rows = await tx
      .getRepository(LedgerEntryEntity)
      .createQueryBuilder('entry')
      .where('entry.wallet_id = :walletId', { walletId })
      .andWhere('entry.entry_type = :type', { type: LedgerEntryType.TOP_UP })
      .andWhere('entry.created_at >= :start', { start: day.start })
      .andWhere('entry.created_at < :end', { end: day.end })
      .getMany();
    return rows.map((row) => row.amount);
  }

  async page(
    walletId: string,
    page: NormalizedPage,
    tx: Tx,
  ): Promise<LedgerPage> {
    const repo = tx.getRepository(LedgerEntryEntity);
    const [items, total] = await repo.findAndCount({
      where: { walletId },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: page.offset,
      take: page.pageSize,
    });
    return { items: items.map(toRecord), total };
  }

  async insert(input: LedgerInsertInput, tx: Tx): Promise<LedgerEntryRecord> {
    const repo = tx.getRepository(LedgerEntryEntity);
    const saved = await repo.save(
      repo.create({
        walletId: input.walletId,
        type: input.type,
        amount: input.amount,
        referenceId: input.referenceId,
      }),
    );
    return toRecord(saved);
  }
}
