import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { TopUpRecord, TopUpRepository } from '../application/top-up.repository';
import { TopUpEntity } from './top-up.entity';

function toRecord(entity: TopUpEntity): TopUpRecord {
  return {
    id: entity.id,
    accountId: entity.accountId,
    walletId: entity.walletId,
    agentAccountId: entity.agentAccountId,
    channel: entity.channel,
    amount: entity.amount,
    idempotencyKey: entity.idempotencyKey,
    fingerprint: entity.fingerprint,
    status: entity.status,
    declineReason: entity.declineReason,
    ledgerEntryId: entity.ledgerEntryId,
    response: entity.response,
    createdAt: entity.createdAt,
    expiresAt: entity.expiresAt,
  };
}

@Injectable()
export class TypeOrmTopUpRepository extends TopUpRepository {
  constructor(
    @InjectRepository(TopUpEntity)
    private readonly topUps: Repository<TopUpEntity>,
  ) {
    super();
  }

  async findActive(
    accountId: string,
    idempotencyKey: string,
    now: Date,
    tx: Tx,
  ): Promise<TopUpRecord | null> {
    const row = await tx.getRepository(TopUpEntity).findOne({
      where: {
        accountId,
        idempotencyKey,
        expiresAt: MoreThan(now),
      },
      order: { createdAt: 'DESC' },
    });
    return row ? toRecord(row) : null;
  }

  async insert(record: TopUpRecord, tx: Tx): Promise<TopUpRecord> {
    const repo = tx.getRepository(TopUpEntity);
    const saved = await repo.save(
      repo.create({
        id: record.id,
        accountId: record.accountId,
        walletId: record.walletId,
        agentAccountId: record.agentAccountId,
        channel: record.channel,
        amount: record.amount,
        idempotencyKey: record.idempotencyKey,
        fingerprint: record.fingerprint,
        status: record.status,
        declineReason: record.declineReason,
        ledgerEntryId: record.ledgerEntryId,
        response: record.response,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      }),
    );
    return toRecord(saved);
  }

  async complete(
    id: string,
    ledgerEntryId: string,
    response: Record<string, unknown>,
    tx: Tx,
  ): Promise<void> {
    await tx
      .getRepository(TopUpEntity)
      .update({ id }, { status: 'COMPLETED', ledgerEntryId, response });
  }
}
