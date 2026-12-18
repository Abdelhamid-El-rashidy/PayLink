import { Injectable } from '@nestjs/common';
import { Money } from '../../../common/domain/money';
import { InsufficientFundsError } from '../../../common/domain/errors';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AccountActor } from '../../accounts-wallet/application/accounts.service';
import { AccountsRepository } from '../../accounts-wallet/application/accounts.repository';
import { LedgerService } from '../../accounts-wallet/application/ledger.service';
import { LedgerEntryType } from '../../accounts-wallet/domain/enums';
import { WalletPort } from '../application/ports/wallet.port';

const FEE_ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';

const PAYMENT_ACTOR: AccountActor = {
  actorId: 'paylink-payment-service',
  actorRole: 'SYSTEM',
};

@Injectable()
export class PaymentWalletAdapter extends WalletPort {
  constructor(
    private readonly accounts: AccountsRepository,
    private readonly ledger: LedgerService,
  ) {
    super();
  }

  async hold(accountId: string, total: Money, paymentId: string, tx: Tx) {
    const wallet = await this.requireWallet(accountId, tx);
    await this.ledger.lockWallet(wallet.id, tx);
    const balances = await this.ledger.balances(wallet.id, tx);
    if (balances.available.lt(total)) {
      throw new InsufficientFundsError(
        balances.available.toString(),
        total.toString(),
      );
    }
    await this.ledger.append(
      {
        walletId: wallet.id,
        type: LedgerEntryType.HOLD_PLACED,
        amount: total,
        referenceId: paymentId,
        actor: PAYMENT_ACTOR,
      },
      tx,
    );
  }

  async captureHold(
    total: Money,
    paymentId: string,
    opts: {
      serviceFee: Money;
      agentCommission?: Money;
      agentAccountId?: string;
    },
    tx: Tx,
  ) {
    const payment = await tx.query(
      'SELECT account_id FROM payment WHERE payment_id = $1',
      [paymentId],
    );
    if (!payment[0]) throw new Error(`Payment ${paymentId} not found`);
    const wallet = await this.requireWallet(payment[0].account_id, tx);
    await this.ledger.append(
      {
        walletId: wallet.id,
        type: LedgerEntryType.HOLD_CAPTURED,
        amount: total,
        referenceId: paymentId,
        actor: PAYMENT_ACTOR,
      },
      tx,
    );
    if (opts.serviceFee.isPositive()) {
      const feeWallet = await this.requireWallet(FEE_ACCOUNT_ID, tx);
      await this.ledger.append(
        {
          walletId: feeWallet.id,
          type: LedgerEntryType.FEE_CREDIT,
          amount: opts.serviceFee,
          referenceId: paymentId,
          actor: PAYMENT_ACTOR,
        },
        tx,
      );
    }
    if (opts.agentCommission?.isPositive() && opts.agentAccountId) {
      const agentWallet = await this.requireWallet(opts.agentAccountId, tx);
      await this.ledger.append(
        {
          walletId: agentWallet.id,
          type: LedgerEntryType.COMMISSION_CREDIT,
          amount: opts.agentCommission,
          referenceId: paymentId,
          actor: PAYMENT_ACTOR,
        },
        tx,
      );
    }
  }

  async releaseHold(
    accountId: string,
    total: Money,
    paymentId: string,
    tx: Tx,
  ) {
    const wallet = await this.requireWallet(accountId, tx);
    await this.ledger.append(
      {
        walletId: wallet.id,
        type: LedgerEntryType.HOLD_RELEASED,
        amount: total,
        referenceId: paymentId,
        actor: PAYMENT_ACTOR,
      },
      tx,
    );
  }

  private async requireWallet(accountId: string, tx: Tx) {
    const wallet = await this.accounts.findWalletByAccountId(accountId, tx);
    if (!wallet) throw new Error(`Wallet for account ${accountId} not found`);
    return wallet;
  }
}
