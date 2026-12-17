import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../../common/domain/clock';
import { ConflictError } from '../../../common/domain/errors';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import {
  PaymentRecord,
  PaymentRepository,
} from '../application/ports/payment.repository';
import { assertTransition, PaymentState } from '../domain/payment-state';
import { PaymentEntity } from './payment.entity';

@Injectable()
export class TypeOrmPaymentRepository extends PaymentRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {
    super();
  }

  async insert(record: PaymentRecord, tx: Tx): Promise<void> {
    await tx.insert(PaymentEntity, {
      id: record.id,
      paymentRef: record.paymentRef,
      idempotencyKey: record.idempotencyKey,
      accountId: record.accountId,
      agentAccountId: null,
      billerId: record.billerId,
      serviceId: record.serviceId,
      subscriberRef: record.subscriberRef,
      state: record.state,
      billAmount: record.billAmount,
      serviceFee: record.serviceFee,
      totalAmount: record.totalAmount,
      failureReason: record.failureReason,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  async findById(id: string, tx?: Tx): Promise<PaymentRecord | null> {
    const manager = tx ?? this.dataSource.manager;
    const entity = await manager.findOne(PaymentEntity, { where: { id } });
    return entity ? this.toRecord(entity) : null;
  }

  async findByRef(ref: string, tx?: Tx): Promise<PaymentRecord | null> {
    const manager = tx ?? this.dataSource.manager;
    const entity = await manager.findOne(PaymentEntity, {
      where: { paymentRef: ref },
    });
    return entity ? this.toRecord(entity) : null;
  }

  async updateState(
    id: string,
    from: PaymentState,
    to: PaymentState,
    reason: string | null,
    tx: Tx,
  ): Promise<void> {
    assertTransition(from, to);

    const result = await tx
      .createQueryBuilder()
      .update(PaymentEntity)
      .set({
        state: to,
        failureReason: reason,
        updatedAt: this.clock.now(),
      })
      .where('id = :id AND state = :from', { id, from })
      .execute();

    if (result.affected !== 1) {
      throw new ConflictError(
        `Payment ${id} is not in state ${from}`,
        'PAYMENT_STATE_CONFLICT',
        { id, from, to },
      );
    }
  }

  private toRecord(entity: PaymentEntity): PaymentRecord {
    return {
      id: entity.id,
      paymentRef: entity.paymentRef,
      idempotencyKey: entity.idempotencyKey,
      accountId: entity.accountId,
      billerId: entity.billerId,
      serviceId: entity.serviceId,
      subscriberRef: entity.subscriberRef,
      state: entity.state,
      billAmount: entity.billAmount,
      serviceFee: entity.serviceFee,
      totalAmount: entity.totalAmount,
      failureReason: entity.failureReason,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }
}
