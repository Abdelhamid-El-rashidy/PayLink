import { Module } from '@nestjs/common';
import { SchedulerSettings } from '../../common/infrastructure/scheduler-settings';
import { AuditModule } from '../audit/audit.module';
import { BillerIntegrationModule } from '../biller-integration';
import { PaymentPortsModule } from '../integration-bindings/payment-ports.module';
import { ReconciliationController } from './api/reconciliation.controller';
import { ReconciliationScheduler } from './application/reconciliation.scheduler';
import { ReconciliationService } from './application/reconciliation.service';
import { ReconciliationSettings } from './application/reconciliation.settings';

@Module({
  imports: [BillerIntegrationModule, PaymentPortsModule, AuditModule],
  controllers: [ReconciliationController],
  providers: [
    SchedulerSettings,
    ReconciliationSettings,
    ReconciliationService,
    ReconciliationScheduler,
  ],
  exports: [ReconciliationService, ReconciliationScheduler],
})
export class ReconciliationModule {}
