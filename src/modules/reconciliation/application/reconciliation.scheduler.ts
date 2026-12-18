import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import {
  cairoDateKey,
  cairoDayBounds,
} from '../../../common/domain/cairo-time';
import { PeriodicRunner } from '../../../common/infrastructure/periodic-runner';
import { SchedulerSettings } from '../../../common/infrastructure/scheduler-settings';
import { BillerGateway } from '../../biller-integration';
import { hasReachedTimeOfDay } from '../domain/schedule-window';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationSettings } from './reconciliation.settings';

@Injectable()
export class ReconciliationScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReconciliationScheduler.name);
  private readonly runner: PeriodicRunner;

  constructor(
    private readonly clock: Clock,
    private readonly gateway: BillerGateway,
    private readonly reconciliation: ReconciliationService,
    private readonly settings: ReconciliationSettings,
    private readonly schedulers: SchedulerSettings,
  ) {
    this.runner = new PeriodicRunner(
      'ReconciliationScheduler',
      settings.checkIntervalMs,
      () => this.runNightly(),
    );
  }

  onModuleInit(): void {
    if (this.schedulers.enabled) this.runner.start();
  }

  onModuleDestroy(): void {
    this.runner.stop();
  }

  async runNightly(): Promise<number> {
    const now = this.clock.now();
    if (!hasReachedTimeOfDay(now, this.settings.startTime)) return 0;
    const yesterday = cairoDateKey(
      new Date(cairoDayBounds(now).start.getTime() - 1),
    );
    let imported = 0;
    for (const billerCode of this.gateway.registeredCodes()) {
      try {
        const result = await this.reconciliation.reconcile(
          billerCode,
          yesterday,
        );
        if (result.status === 'IMPORTED') imported += 1;
      } catch (error) {
        this.logger.warn(
          `Reconciliation of ${billerCode} for ${yesterday} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    return imported;
  }
}
