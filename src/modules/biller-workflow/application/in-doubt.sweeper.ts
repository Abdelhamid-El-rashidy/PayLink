import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import {
  PaymentOutcomePort,
  PaymentQueryPort,
} from '../../../common/ports/payment.ports';
import { BillerGateway } from '../../biller-integration';
import { BillerWorkflowSettings } from './biller-workflow.settings';

@Injectable()
export class InDoubtSweeper {
  private readonly logger = new Logger(InDoubtSweeper.name);

  constructor(
    private readonly clock: Clock,
    private readonly gateway: BillerGateway,
    private readonly payments: PaymentQueryPort,
    private readonly outcome: PaymentOutcomePort,
    private readonly settings: BillerWorkflowSettings,
  ) {}

  async runOnce(): Promise<number> {
    const now = this.clock.now().getTime();
    let moved = 0;
    for (const code of this.gateway.registeredCodes()) {
      const deadlineMs =
        this.gateway.capabilitiesOf(code).pendingDeadlineMs +
        this.settings.inDoubtGraceMs;
      const stale = await this.payments.findByBillerAndState(
        code,
        'SENT_TO_BILLER',
        new Date(now - deadlineMs),
      );
      for (const payment of stale) {
        try {
          await this.outcome.markUnknown(
            payment.paymentRef,
            'NO_RESPONSE_DEADLINE',
          );
          moved += 1;
        } catch (error) {
          this.logger.error(
            `Could not mark ${payment.paymentRef} unknown: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }
    return moved;
  }
}
