import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../common/domain/clock';
import { cairoDayBoundsForDate } from '../../common/domain/cairo-time';
import { PaymentEventType } from '../../common/events/payment-events';
import {
  FailureReason,
  OutcomeResult,
  OutcomeSource,
  PaymentOutcomePort,
  PaymentQueryPort,
  PaymentSnapshot,
  PaymentStateName,
} from '../../common/ports/payment.ports';
import { UnitOfWork } from '../../common/infrastructure/unit-of-work';
import { BillerCatalogQuery } from '../biller-catalog';
import { OutboxWriter } from '../outbox';
import { PaymentRepository } from '../payment/application/ports/payment.repository';
import { WalletPort } from '../payment/application/ports/wallet.port';
import { PaymentState } from '../payment/domain/payment-state';
import { PaymentEntity } from '../payment/infrastructure/payment.entity';
import { PaymentEventPayload } from '../../common/events/payment-events';
import { calculateAgentCommission } from '../fees-commissions';

@Injectable()
export class PaymentOutcomeAdapter extends PaymentOutcomePort {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly payments: PaymentRepository,
    private readonly wallet: WalletPort,
    private readonly catalog: BillerCatalogQuery,
    private readonly outbox: OutboxWriter,
    private readonly clock: Clock,
  ) {
    super();
  }

  async markSentToBiller(paymentRef: string): Promise<PaymentSnapshot | null> {
    return this.uow.run(async (tx) => {
      const payment = await this.payments.findByRef(paymentRef, tx);
      if (!payment || payment.state !== PaymentState.FUNDS_HELD) return null;
      await this.payments.updateState(
        payment.id,
        PaymentState.FUNDS_HELD,
        PaymentState.SENT_TO_BILLER,
        null,
        tx,
      );
      return this.snapshot(payment, PaymentState.SENT_TO_BILLER);
    });
  }

  async complete(
    paymentRef: string,
    _source: OutcomeSource,
  ): Promise<OutcomeResult> {
    return this.uow.run(async (tx) => {
      const payment = await this.payments.findByRef(paymentRef, tx);
      if (!payment) return { applied: false, state: 'FAILED' };
      if (
        payment.state === PaymentState.COMPLETED ||
        payment.state === PaymentState.REFUNDED
      ) {
        return { applied: false, state: payment.state };
      }
      if (
        payment.state !== PaymentState.SENT_TO_BILLER &&
        payment.state !== PaymentState.UNKNOWN
      ) {
        return { applied: false, state: payment.state };
      }
      await this.wallet.captureHold(
        payment.totalAmount,
        payment.id,
        {
          serviceFee: payment.serviceFee,
          agentCommission: calculateAgentCommission(
            payment.serviceFee,
            Boolean(payment.agentAccountId),
          ),
          agentAccountId: payment.agentAccountId ?? undefined,
        },
        tx,
      );
      await this.payments.updateState(
        payment.id,
        payment.state,
        PaymentState.COMPLETED,
        null,
        tx,
      );
      await this.emit(
        PaymentEventType.COMPLETED,
        payment,
        PaymentState.COMPLETED,
        undefined,
        tx,
      );
      return { applied: true, state: PaymentState.COMPLETED };
    });
  }

  async fail(
    paymentRef: string,
    reason: FailureReason,
    _source: OutcomeSource,
  ): Promise<OutcomeResult> {
    return this.uow.run(async (tx) => {
      const payment = await this.payments.findByRef(paymentRef, tx);
      if (!payment) return { applied: false, state: 'FAILED' };
      if (
        payment.state === PaymentState.FAILED ||
        payment.state === PaymentState.REFUNDED ||
        payment.state === PaymentState.COMPLETED
      ) {
        return { applied: false, state: payment.state };
      }
      if (
        payment.state !== PaymentState.SENT_TO_BILLER &&
        payment.state !== PaymentState.UNKNOWN
      ) {
        return { applied: false, state: payment.state };
      }
      await this.wallet.releaseHold(
        payment.accountId,
        payment.totalAmount,
        payment.id,
        tx,
      );
      await this.payments.updateState(
        payment.id,
        payment.state,
        PaymentState.FAILED,
        reason.message,
        tx,
      );
      await this.emit(
        PaymentEventType.FAILED,
        payment,
        PaymentState.FAILED,
        reason.message,
        tx,
      );
      await this.payments.updateState(
        payment.id,
        PaymentState.FAILED,
        PaymentState.REFUNDED,
        reason.message,
        tx,
      );
      return { applied: true, state: PaymentState.REFUNDED };
    });
  }

  async markUnknown(paymentRef: string, cause: string): Promise<OutcomeResult> {
    return this.uow.run(async (tx) => {
      const payment = await this.payments.findByRef(paymentRef, tx);
      if (!payment || payment.state !== PaymentState.SENT_TO_BILLER) {
        return { applied: false, state: payment?.state ?? PaymentState.FAILED };
      }
      await this.payments.updateState(
        payment.id,
        PaymentState.SENT_TO_BILLER,
        PaymentState.UNKNOWN,
        cause,
        tx,
      );
      await this.emit(
        PaymentEventType.UNKNOWN,
        payment,
        PaymentState.UNKNOWN,
        cause,
        tx,
      );
      return { applied: true, state: PaymentState.UNKNOWN };
    });
  }

  private async emit(
    type: string,
    payment: any,
    state: PaymentState,
    failureReason: string | undefined,
    tx: any,
  ) {
    const billers = await this.catalog.listActiveBillers();
    const biller = billers.find((item) => item.billerId === payment.billerId);
    const billerName = biller?.name ?? 'Biller';
    const payload: PaymentEventPayload = {
      paymentRef: payment.paymentRef,
      accountId: payment.accountId,
      billerCode: billerName.toLowerCase().replace(/[^a-z0-9]/g, ''),
      billerName,
      subscriberRef: payment.subscriberRef,
      billAmount: payment.billAmount.toString(),
      serviceFee: payment.serviceFee.toString(),
      totalAmount: payment.totalAmount.toString(),
      state,
      ...(failureReason ? { failureReason } : {}),
    };
    await this.outbox.add(
      { type, aggregateRef: payment.paymentRef, payload },
      tx,
    );
  }

  private async snapshot(
    payment: any,
    state: PaymentState,
  ): Promise<PaymentSnapshot> {
    const biller = (await this.catalog.listActiveBillers()).find(
      (item) => item.billerId === payment.billerId,
    );
    return {
      paymentRef: payment.paymentRef,
      accountId: payment.accountId,
      billerCode: (biller?.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''),
      subscriberRef: payment.subscriberRef,
      billAmount: payment.billAmount,
      serviceFee: payment.serviceFee,
      totalAmount: payment.totalAmount,
      state,
      sentToBillerAt: this.clock.now(),
    };
  }
}

@Injectable()
export class PaymentQueryAdapter extends PaymentQueryPort {
  constructor(
    private readonly dataSource: DataSource,
    private readonly catalog: BillerCatalogQuery,
  ) {
    super();
  }

  async findByRef(paymentRef: string): Promise<PaymentSnapshot | null> {
    const row = await this.dataSource
      .getRepository(PaymentEntity)
      .findOne({ where: { paymentRef } });
    return row ? this.toSnapshot(row) : null;
  }

  async findByBillerAndDate(
    billerCode: string,
    date: string,
  ): Promise<PaymentSnapshot[]> {
    const billerId = await this.billerId(billerCode);
    if (!billerId) return [];
    const bounds = cairoDayBoundsForDate(date);
    const rows = await this.dataSource
      .getRepository(PaymentEntity)
      .createQueryBuilder('p')
      .where('p.biller_id = :billerId', { billerId })
      .andWhere('p.created_at >= :start AND p.created_at < :end', bounds)
      .getMany();
    return Promise.all(rows.map((row) => this.toSnapshot(row)));
  }

  async findByBillerAndState(
    billerCode: string,
    state: PaymentStateName,
    olderThan?: Date,
  ): Promise<PaymentSnapshot[]> {
    const billerId = await this.billerId(billerCode);
    if (!billerId) return [];
    const query = this.dataSource
      .getRepository(PaymentEntity)
      .createQueryBuilder('p')
      .where('p.biller_id = :billerId AND p.state = :state', {
        billerId,
        state,
      });
    if (olderThan) query.andWhere('p.updated_at <= :olderThan', { olderThan });
    const rows = await query.getMany();
    return Promise.all(rows.map((row) => this.toSnapshot(row)));
  }

  private async billerId(code: string): Promise<string | null> {
    const billers = await this.catalog.listActiveBillers();
    return (
      billers.find(
        (item) => item.name.toLowerCase().replace(/[^a-z0-9]/g, '') === code,
      )?.billerId ?? null
    );
  }

  private async toSnapshot(row: PaymentEntity): Promise<PaymentSnapshot> {
    const billers = await this.catalog.listActiveBillers();
    const biller = billers.find((item) => item.billerId === row.billerId);
    return {
      paymentRef: row.paymentRef,
      accountId: row.accountId,
      billerCode: (biller?.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''),
      subscriberRef: row.subscriberRef,
      billAmount: row.billAmount,
      serviceFee: row.serviceFee,
      totalAmount: row.totalAmount,
      state: row.state,
      sentToBillerAt: row.updatedAt,
    };
  }
}
