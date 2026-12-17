import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AccountsController } from './api/accounts.controller';
import { SupportAccountsController } from './api/support-accounts.controller';
import { WalletController } from './api/wallet.controller';
import { AccountsRepository } from './application/accounts.repository';
import { AccountsService } from './application/accounts.service';
import { CardTopUpPort } from './application/card-top-up.port';
import { LedgerRepository } from './application/ledger.repository';
import { LedgerService } from './application/ledger.service';
import { OtpDeliveryPort } from './application/otp-delivery.port';
import { OtpService } from './application/otp.service';
import { TopUpRepository } from './application/top-up.repository';
import { WalletService } from './application/wallet.service';
import { DbAccountSecurityAdapter } from './infrastructure/account-security.adapter';
import {
  AccountEntity,
  WalletEntity,
} from './infrastructure/account-wallet.entity';
import { LedgerEntryEntity } from './infrastructure/ledger-entry.entity';
import { NoopOtpDeliveryAdapter } from './infrastructure/noop-otp-delivery.adapter';
import { OtpVerificationEntity } from './infrastructure/otp-verification.entity';
import { SimulatedCardTopUpAdapter } from './infrastructure/simulated-card-top-up.adapter';
import { TopUpEntity } from './infrastructure/top-up.entity';
import { TypeOrmLedgerRepository } from './infrastructure/typeorm-ledger.repository';
import { TypeOrmTopUpRepository } from './infrastructure/typeorm-top-up.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccountEntity,
      WalletEntity,
      OtpVerificationEntity,
      LedgerEntryEntity,
      TopUpEntity,
    ]),
    AuditModule,
  ],
  controllers: [
    AccountsController,
    SupportAccountsController,
    WalletController,
  ],
  providers: [
    AccountsRepository,
    AccountsService,
    OtpService,
    DbAccountSecurityAdapter,
    { provide: OtpDeliveryPort, useClass: NoopOtpDeliveryAdapter },
    { provide: LedgerRepository, useClass: TypeOrmLedgerRepository },
    { provide: TopUpRepository, useClass: TypeOrmTopUpRepository },
    { provide: CardTopUpPort, useClass: SimulatedCardTopUpAdapter },
    LedgerService,
    WalletService,
  ],
  exports: [
    AccountsRepository,
    AccountsService,
    DbAccountSecurityAdapter,
    LedgerRepository,
    LedgerService,
    TopUpRepository,
    CardTopUpPort,
    WalletService,
    TypeOrmModule,
  ],
})
export class AccountsWalletModule {}
