import { Module } from '@nestjs/common';
import {
  PaymentOutcomePort,
  PaymentQueryPort,
} from '../../common/ports/payment.ports';
import { OutboxModule } from '../outbox';
import { BillerCatalogModule } from '../biller-catalog/biller-catalog.module';
import { PaymentModule } from '../payment/payment.module';
import {
  PaymentOutcomeAdapter,
  PaymentQueryAdapter,
} from './payment-outcome.adapter';

@Module({
  imports: [PaymentModule, BillerCatalogModule, OutboxModule],
  providers: [
    { provide: PaymentOutcomePort, useClass: PaymentOutcomeAdapter },
    { provide: PaymentQueryPort, useClass: PaymentQueryAdapter },
  ],
  exports: [PaymentOutcomePort, PaymentQueryPort],
})
export class PaymentPortsModule {}
