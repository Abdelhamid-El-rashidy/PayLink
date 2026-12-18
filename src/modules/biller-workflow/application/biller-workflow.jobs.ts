import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PeriodicRunner } from '../../../common/infrastructure/periodic-runner';
import { SchedulerSettings } from '../../../common/infrastructure/scheduler-settings';
import { InDoubtSweeper } from './in-doubt.sweeper';
import { BillerWorkflowSettings } from './biller-workflow.settings';
import { RequeryService } from './requery.service';

@Injectable()
export class BillerWorkflowJobs implements OnModuleInit, OnModuleDestroy {
  private readonly runners: PeriodicRunner[];

  constructor(
    private readonly schedulers: SchedulerSettings,
    requery: RequeryService,
    sweeper: InDoubtSweeper,
    settings: BillerWorkflowSettings,
  ) {
    this.runners = [
      new PeriodicRunner(
        'RequeryScheduler',
        settings.requeryPollIntervalMs,
        () => requery.runDueAttempts(),
      ),
      new PeriodicRunner(
        'InDoubtSweeper',
        settings.inDoubtSweepIntervalMs,
        () => sweeper.runOnce(),
      ),
    ];
  }

  onModuleInit(): void {
    if (!this.schedulers.enabled) return;
    this.runners.forEach((runner) => runner.start());
  }

  onModuleDestroy(): void {
    this.runners.forEach((runner) => runner.stop());
  }
}
