import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PlatformModule } from './common/platform.module';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AccountsWalletModule } from './modules/accounts-wallet';
import { AuthModule } from './modules/auth';
import { AuditModule } from './modules/audit/audit.module';
import { BillerCatalogModule } from './modules/biller-catalog/biller-catalog.module';
import { BillerWorkflowModule } from './modules/biller-workflow';
import { FeesCommissionsModule } from './modules/fees-commissions/fees-commissions.module';
import { NotificationsModule } from './modules/notifications';
import { OutboxModule } from './modules/outbox';
import { PaymentModule } from './modules/payment/payment.module';
import { ReconciliationModule } from './modules/reconciliation';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    PlatformModule,
    HealthModule,
    AccountsWalletModule,
    AuthModule,
    AuditModule,
    BillerCatalogModule,
    FeesCommissionsModule,
    OutboxModule,
    PaymentModule,
    BillerWorkflowModule,
    NotificationsModule,
    ReconciliationModule,
  ],
})
export class AppModule {}
