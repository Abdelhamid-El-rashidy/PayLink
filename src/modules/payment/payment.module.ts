import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  BillerInactiveError,
  ServiceInactiveError,
  ServiceNotFoundError,
} from '../../common/domain/errors';
import { BillerCatalogQuery } from '../biller-catalog';
import { BillerCatalogModule } from '../biller-catalog/biller-catalog.module';
import { PaymentStatsPort } from '../fees-commissions';
import { FeesCommissionsModule } from '../fees-commissions/fees-commissions.module';
import { IdempotencyService } from './application/idempotency.service';
import { PayBillService } from './application/pay-bill.service';
import { PaymentProcessor } from './application/payment-processor.service';
import { PaymentQueryService } from './application/payment-query.service';
import { UnknownResolver } from './application/unknown-resolver.service';
import { UnknownRetryScheduler } from './application/unknown-retry.scheduler';
import { BillerCatalogPort } from './application/ports/biller-catalog.port';
import { BillerGatewayPort } from './application/ports/biller-gateway.port';
import { PaymentRepository } from './application/ports/payment.repository';
import { WalletPort } from './application/ports/wallet.port';
import { PaymentsController } from './api/payments.controller';
import { SupportPaymentsController } from './api/support-payments.controller';
import { IdempotencyRecordEntity } from './infrastructure/idempotency-record.entity';
import { PaymentEntity } from './infrastructure/payment.entity';
import { TypeOrmPaymentRepository } from './infrastructure/payment.repository.impl';
import { NotImplementedBillerGateway } from './infrastructure/stubs/not-implemented-biller-gateway.adapter';
import { NotImplementedWalletAdapter } from './infrastructure/stubs/not-implemented-wallet.adapter';
import { TypeOrmPaymentStatsAdapter } from './infrastructure/typeorm-payment-stats.adapter';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentEntity, IdempotencyRecordEntity]),
    BillerCatalogModule,
    FeesCommissionsModule,
  ],
  providers: [
    IdempotencyService,
    PayBillService,
    PaymentProcessor,
    PaymentQueryService,
    UnknownResolver,
    UnknownRetryScheduler,
    { provide: PaymentRepository, useClass: TypeOrmPaymentRepository },
    { provide: PaymentStatsPort, useClass: TypeOrmPaymentStatsAdapter },
    { provide: WalletPort, useClass: NotImplementedWalletAdapter },
    { provide: BillerGatewayPort, useClass: NotImplementedBillerGateway },
    {
      provide: BillerCatalogPort,
      useFactory: (query: BillerCatalogQuery): BillerCatalogPort => ({
        async getService(serviceId: string) {
          try {
            const service = await query.getPayableService(serviceId);
            return {
              billerId: service.billerId,
              serviceType: service.serviceType,
              active: service.active && service.billerActive,
            };
          } catch (err) {
            if (
              err instanceof ServiceNotFoundError ||
              err instanceof BillerInactiveError ||
              err instanceof ServiceInactiveError
            ) {
              return null;
            }
            throw err;
          }
        },
      }),
      inject: [BillerCatalogQuery],
    },
  ],
  controllers: [PaymentsController, SupportPaymentsController],
  exports: [
    PayBillService,
    PaymentProcessor,
    PaymentRepository,
    PaymentStatsPort,
  ],
})
export class PaymentModule {}
