import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Clock } from '../../../common/domain/clock';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { computeExpiry, decide, hashRequest } from '../domain/idempotency';
import {
  IdempotencyConflictError,
  IdempotencyInProgressError,
} from '../domain/idempotency.errors';
import { IdempotencyRecordEntity } from '../infrastructure/idempotency-record.entity';

export type BeginResult =
  | { outcome: 'PROCEED'; recordId: string }
  | {
      outcome: 'REPLAY';
      paymentId: string | null;
      responseSnapshot: Record<string, unknown> | null;
    };

@Injectable()
export class IdempotencyService {
  constructor(private readonly clock: Clock) {}

  async begin(
    scope: string,
    key: string,
    body: unknown,
    tx: Tx,
  ): Promise<BeginResult> {
    const hash = hashRequest(body);
    const now = this.clock.now();
    const expiresAt = computeExpiry(now);
    const recordId = randomUUID();

    const newRecordValues = {
      id: recordId,
      scope,
      idempotencyKey: key,
      requestHash: hash,
      status: 'IN_PROGRESS' as const,
      paymentId: null,
      responseSnapshot: null,
      createdAt: now,
      expiresAt,
    };

    const insertResult = await tx
      .createQueryBuilder()
      .insert()
      .into(IdempotencyRecordEntity)
      .values(newRecordValues)
      .orIgnore()
      .returning(['id'])
      .execute();

    if (Array.isArray(insertResult.raw) && insertResult.raw.length === 1) {
      return { outcome: 'PROCEED', recordId };
    }

    const existing = await tx.findOne(IdempotencyRecordEntity, {
      where: { scope, idempotencyKey: key },
      lock: { mode: 'pessimistic_write' },
    });

    const decision = decide(existing, hash, now);
    switch (decision) {
      case 'PROCEED': {
        if (existing === null) {
          await tx
            .createQueryBuilder()
            .insert()
            .into(IdempotencyRecordEntity)
            .values(newRecordValues)
            .execute();
        } else {
          await tx.update(
            IdempotencyRecordEntity,
            { id: existing.id },
            {
              id: recordId,
              requestHash: hash,
              status: 'IN_PROGRESS',
              expiresAt,
              paymentId: null,
              responseSnapshot: null,
            },
          );
        }
        return { outcome: 'PROCEED', recordId: existing.id };
      }
      case 'REPLAY':
        return {
          outcome: 'REPLAY',
          paymentId: existing?.paymentId ?? null,
          responseSnapshot: existing?.responseSnapshot ?? null,
        };
      case 'IN_PROGRESS':
        throw new IdempotencyInProgressError();
      case 'CONFLICT':
        throw new IdempotencyConflictError();
    }
  }

  async complete(
    recordId: string,
    paymentId: string,
    responseSnapshot: Record<string, unknown>,
    tx: Tx,
  ): Promise<void> {
    await tx.update(
      IdempotencyRecordEntity,
      { id: recordId },
      {
        status: 'COMPLETED',
        paymentId,
        responseSnapshot,
      },
    );
  }
}
