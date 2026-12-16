import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsController } from './api/accounts.controller';
import { AccountsRepository } from './application/accounts.repository';
import { AccountsService } from './application/accounts.service';
import { OtpService } from './application/otp.service';
import {
  AccountEntity,
  WalletEntity,
} from './infrastructure/account-wallet.entity';
import { OtpVerificationEntity } from './infrastructure/otp-verification.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccountEntity,
      WalletEntity,
      OtpVerificationEntity,
    ]),
  ],
  controllers: [AccountsController],
  providers: [AccountsRepository, AccountsService, OtpService],
  exports: [AccountsRepository, AccountsService, TypeOrmModule],
})
export class AccountsWalletModule {}
