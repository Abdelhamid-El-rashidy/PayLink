import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AccountsController } from './api/accounts.controller';
import { AccountsRepository } from './application/accounts.repository';
import { AccountsService } from './application/accounts.service';
import { OtpDeliveryPort } from './application/otp-delivery.port';
import { OtpService } from './application/otp.service';
import { DbAccountSecurityAdapter } from './infrastructure/account-security.adapter';
import {
  AccountEntity,
  WalletEntity,
} from './infrastructure/account-wallet.entity';
import { NoopOtpDeliveryAdapter } from './infrastructure/noop-otp-delivery.adapter';
import { OtpVerificationEntity } from './infrastructure/otp-verification.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccountEntity,
      WalletEntity,
      OtpVerificationEntity,
    ]),
    AuditModule,
  ],
  controllers: [AccountsController],
  providers: [
    AccountsRepository,
    AccountsService,
    OtpService,
    DbAccountSecurityAdapter,
    { provide: OtpDeliveryPort, useClass: NoopOtpDeliveryAdapter },
  ],
  exports: [
    AccountsRepository,
    AccountsService,
    DbAccountSecurityAdapter,
    TypeOrmModule,
  ],
})
export class AccountsWalletModule {}
