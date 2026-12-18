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
import { AccountsWalletModule } from '../accounts-wallet';
import { BillerIntegrationModule } from '../biller-integration';
import { OutboxModule } from '../outbox';
import { IdempotencyService } from './application/idempotency.service';
import { PayBillService } from './application/pay-bill.service';
import { PaymentProcessor } from './application/payment-processor.service';
import { PaymentQueryService } from './application/payment-query.service';
import { BillerCatalogPort } from './application/ports/biller-catalog.port';
import { BillerGatewayPort } from './application/ports/biller-gateway.port';
import { PaymentRepository } from './application/ports/payment.repository';
import { WalletPort } from './application/ports/wallet.port';
import { PaymentsController } from './api/payments.controller';
import { SupportPaymentsController } from './api/support-payments.controller';
import { IdempotencyRecordEntity } from './infrastructure/idempotency-record.entity';
import { PaymentEntity } from './infrastructure/payment.entity';
import { TypeOrmPaymentRepository } from './infrastructure/payment.repository.impl';
import { PaymentBillerGatewayAdapter } from './infrastructure/payment-biller-gateway.adapter';
import { PaymentWalletAdapter } from './infrastructure/payment-wallet.adapter';
import { TypeOrmPaymentStatsAdapter } from './infrastructure/typeorm-payment-stats.adapter';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentEntity, IdempotencyRecordEntity]),
    BillerCatalogModule,
    FeesCommissionsModule,
    AccountsWalletModule,
    BillerIntegrationModule,
    OutboxModule,
  ],
  providers: [
    IdempotencyService,
    PayBillService,
    PaymentProcessor,
    PaymentQueryService,
    { provide: PaymentRepository, useClass: TypeOrmPaymentRepository },
    { provide: PaymentStatsPort, useClass: TypeOrmPaymentStatsAdapter },
    { provide: WalletPort, useClass: PaymentWalletAdapter },
    { provide: BillerGatewayPort, useClass: PaymentBillerGatewayAdapter },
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
    WalletPort,
    BillerGatewayPort,
  ],
})
export class PaymentModule {}
