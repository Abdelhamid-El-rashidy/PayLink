import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../../common/domain/clock';
import { claimWithLease } from '../../../common/infrastructure/lease-claim';
import { PaymentQueryPort } from '../../../common/ports/payment.ports';
import { BillerGateway } from '../../biller-integration';
import { planRequeryTimes } from '../domain/requery-plan';
import { RequeryAttemptEntity } from '../infrastructure/requery-attempt.entity';
import { BillerOutcomeApplier } from './biller-outcome.applier';
import { BillerWorkflowSettings } from './biller-workflow.settings';

@Injectable()
export class RequeryService {
  private readonly logger = new Logger(RequeryService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly gateway: BillerGateway,
    private readonly payments: PaymentQueryPort,
    private readonly applier: BillerOutcomeApplier,
    private readonly settings: BillerWorkflowSettings,
  ) {}

  async schedule(paymentRef: string): Promise<void> {
    const times = planRequeryTimes(
      this.clock.now(),
      this.settings.requeryDelaysMinutes,
    );
    if (times.length === 0) return;
    await this.dataSource
      .createQueryBuilder()
      .insert()
      .into(RequeryAttemptEntity)
      .values(
        times.map((scheduledAt, index) => ({
          paymentRef,
          attemptNo: index + 1,
          scheduledAt,
          status: 'PENDING',
        })),
      )
      .orIgnore()
      .execute();
  }

  async runDueAttempts(): Promise<number> {
    const now = this.clock.now();
    const attempts = await claimWithLease(
      this.dataSource,
      RequeryAttemptEntity,
      {
        alias: 'a',
        where: "a.status = 'PENDING' AND a.scheduledAt <= :now",
        params: { now },
        orderBy: 'a.scheduledAt',
        limit: this.settings.requeryBatchSize,
        now,
        leaseUntil: new Date(now.getTime() + this.settings.requeryLeaseMs),
      },
    );
    await Promise.all(attempts.map((attempt) => this.execute(attempt)));
    return attempts.length;
  }

  private async execute(attempt: RequeryAttemptEntity): Promise<void> {
    try {
      const payment = await this.payments.findByRef(attempt.paymentRef);
      if (!payment || payment.state !== 'UNKNOWN') {
        await this.finish(attempt, 'SKIPPED', payment?.state ?? 'NOT_FOUND');
        return;
      }
      const result = await this.gateway.queryStatus(
        payment.billerCode,
        attempt.paymentRef,
      );
      const resolution = await this.applier.applyDefinitive(
        attempt.paymentRef,
        result,
        'REQUERY',
      );
      await this.finish(attempt, 'DONE', resolution);
    } catch (error) {
      this.logger.error(
        `Requery attempt ${attempt.attemptNo} for ${attempt.paymentRef} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async finish(
    attempt: RequeryAttemptEntity,
    status: 'DONE' | 'SKIPPED',
    outcome: string,
  ): Promise<void> {
    await this.dataSource
      .getRepository(RequeryAttemptEntity)
      .update(attempt.id, {
        status,
        outcome,
        executedAt: this.clock.now(),
        lockedUntil: null,
      });
  }
}
