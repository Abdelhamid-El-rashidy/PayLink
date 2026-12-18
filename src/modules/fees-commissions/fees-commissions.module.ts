import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { LimitsConfig } from '../../config/limits.config';
import { FeeConfigStore } from './application/fee-config.store';
import { FeePolicy } from './application/fee-policy.port';
import { FeePolicyService } from './application/fee-policy.service';
import {
  AccountSecurityPort,
  PaymentStatsPort,
} from './application/fraud-ports';
import { PaymentValidationService } from './application/payment-validation.service';
import { FeeRuleEntity } from './infrastructure/fee-rule.entity';
import { PromotionEntity } from './infrastructure/promotion.entity';
import { SystemLimitEntity } from './infrastructure/system-limit.entity';
import { DbFeeConfigStore } from './infrastructure/db-fee-config.store';
import { DbLimitsConfig } from './infrastructure/db-limits.config';
import { UnavailablePaymentStatsAdapter } from './infrastructure/unavailable-payment-stats.adapter';
import { AuditModule } from '../audit/audit.module';
import {
  AccountsWalletModule,
  DbAccountSecurityAdapter,
} from '../accounts-wallet';
import { AdminLimitsController } from './api/admin-limits.controller';
import { AdminReportsController } from './api/admin-reports.controller';
import { AdminFeesController } from './api/admin-fees.controller';
import { AdminPromotionsController } from './api/admin-promotions.controller';
import { ReportingPort } from './application/reporting.port';
import { TypeOrmReportingAdapter } from './infrastructure/typeorm-reporting.adapter';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      FeeRuleEntity,
      PromotionEntity,
      SystemLimitEntity,
    ]),
    ConfigModule,
    AuditModule,
    AccountsWalletModule,
  ],
  providers: [
    { provide: FeeConfigStore, useClass: DbFeeConfigStore },
    { provide: FeePolicy, useClass: FeePolicyService },
    { provide: LimitsConfig, useClass: DbLimitsConfig },
    { provide: AccountSecurityPort, useExisting: DbAccountSecurityAdapter },
    { provide: PaymentStatsPort, useClass: UnavailablePaymentStatsAdapter },
    { provide: ReportingPort, useClass: TypeOrmReportingAdapter },
    PaymentValidationService,
  ],
  controllers: [
    AdminLimitsController,
    AdminReportsController,
    AdminFeesController,
    AdminPromotionsController,
  ],
  exports: [
    FeePolicy,
    PaymentValidationService,
    FeeConfigStore,
    LimitsConfig,
    AccountSecurityPort,
  ],
})
export class FeesCommissionsModule {}
