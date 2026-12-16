import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccountEntity,
  WalletEntity,
} from './infrastructure/account-wallet.entity';
import { AccountsRepository } from './application/accounts.repository';
import { AccountsService } from './application/accounts.service';

@Module({
  imports: [TypeOrmModule.forFeature([AccountEntity, WalletEntity])],
  providers: [AccountsRepository, AccountsService],
  exports: [AccountsRepository, AccountsService, TypeOrmModule],
})
export class AccountsWalletModule {}
