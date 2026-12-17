import { Injectable } from '@nestjs/common';
import { Money } from '../../../../common/domain/money';
import { Tx } from '../../../../common/infrastructure/unit-of-work';
import { WalletPort } from '../../application/ports/wallet.port';
import { NotImplementedError } from '../../domain/payment.errors';

// TODO: replaced by P1 implementation
@Injectable()
export class NotImplementedWalletAdapter extends WalletPort {
  async hold(
    _accountId: string,
    _total: Money,
    _paymentId: string,
    _tx: Tx,
  ): Promise<void> {
    throw new NotImplementedError('WalletPort.hold is not implemented');
  }

  async captureHold(
    _total: Money,
    _paymentId: string,
    _opts: {
      serviceFee: Money;
      agentCommission?: Money;
      agentAccountId?: string;
    },
    _tx: Tx,
  ): Promise<void> {
    throw new NotImplementedError('WalletPort.captureHold is not implemented');
  }

  async releaseHold(
    _accountId: string,
    _total: Money,
    _paymentId: string,
    _tx: Tx,
  ): Promise<void> {
    throw new NotImplementedError('WalletPort.releaseHold is not implemented');
  }
}
