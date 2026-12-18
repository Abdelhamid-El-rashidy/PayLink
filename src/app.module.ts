import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PlatformModule } from './common/platform.module';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AccountsWalletModule } from './modules/accounts-wallet';
import { AuthModule } from './modules/auth';
import { AuditModule } from './modules/audit/audit.module';
import { BillerCatalogModule } from './modules/biller-catalog/biller-catalog.module';
import { FeesCommissionsModule } from './modules/fees-commissions/fees-commissions.module';
import { PaymentModule } from './modules/payment/payment.module';
import { ScheduleModule } from '@nestjs/schedule/dist/schedule.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    PlatformModule,
    HealthModule,
    AccountsWalletModule,
    AuthModule,
    AuditModule,
    BillerCatalogModule,
    FeesCommissionsModule,
    PaymentModule,
    ScheduleModule.forRoot(),
    // Feature modules are added here as they are built:
    // AccountsWalletModule, AuthModule ...
  ],
})
export class AppModule {}
