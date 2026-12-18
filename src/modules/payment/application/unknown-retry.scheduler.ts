import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Clock } from '../../../common/domain/clock';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { PaymentRepository } from './ports/payment.repository';
import { UnknownResolver } from './unknown-resolver.service';

@Injectable()
export class UnknownRetryScheduler {
  private readonly logger = new Logger(UnknownRetryScheduler.name);

  constructor(
    private readonly uow: UnitOfWork,
    private readonly repository: PaymentRepository,
    private readonly resolver: UnknownResolver,
    private readonly clock: Clock,
  ) {}

  @Cron('*/30 * * * * *')
  async handleDueUnknown(): Promise<void> {
    const due = await this.uow.run((tx) =>
      this.repository.findDueUnknown(this.clock.now(), 20, tx),
    );

    for (const payment of due) {
      try {
        await this.resolver.resolveOne(payment.id);
      } catch (err) {
        this.logger.error(
          `Failed to resolve unknown payment ${payment.id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }
  }
}
