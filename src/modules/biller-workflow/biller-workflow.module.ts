import { Module } from '@nestjs/common';
import { SchedulerSettings } from '../../common/infrastructure/scheduler-settings';
import { BillerIntegrationModule } from '../biller-integration';
import { PaymentPortsModule } from '../integration-bindings/payment-ports.module';
import { OutboxModule } from '../outbox';
import { TopUpNetCallbackController } from './api/topupnet-callback.controller';
import { TopUpNetSignatureGuard } from './api/topupnet-signature.guard';
import { BillerDispatchHandler } from './application/biller-dispatch.handler';
import { BillerOutcomeApplier } from './application/biller-outcome.applier';
import { BillerWorkflowJobs } from './application/biller-workflow.jobs';
import { BillerWorkflowSettings } from './application/biller-workflow.settings';
import { InDoubtSweeper } from './application/in-doubt.sweeper';
import { RequeryScheduleHandler } from './application/requery-schedule.handler';
import { RequeryService } from './application/requery.service';
import { TopUpNetCallbackService } from './application/topupnet-callback.service';

@Module({
  imports: [BillerIntegrationModule, OutboxModule, PaymentPortsModule],
  controllers: [TopUpNetCallbackController],
  providers: [
    SchedulerSettings,
    BillerWorkflowSettings,
    BillerOutcomeApplier,
    BillerDispatchHandler,
    RequeryService,
    RequeryScheduleHandler,
    InDoubtSweeper,
    BillerWorkflowJobs,
    TopUpNetCallbackService,
    TopUpNetSignatureGuard,
  ],
  exports: [RequeryService, InDoubtSweeper, TopUpNetCallbackService],
})
export class BillerWorkflowModule {}
