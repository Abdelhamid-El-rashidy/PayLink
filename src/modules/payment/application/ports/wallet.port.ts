import { Money } from '../../../../common/domain/money';
import { Tx } from '../../../../common/infrastructure/unit-of-work';

export abstract class WalletPort {
  /**
   * Reserves `total` for a payment by moving it from `available` to `held`.
   * Writes ledger entry `HOLD_PLACED` (`available -total`, `held +total`).
   * Must lock the wallet row (`SELECT ... FOR UPDATE`) so concurrent holds are serialized.
   * Throws `InsufficientFundsError` if `available < total`.
   */
  abstract hold(
    accountId: string,
    total: Money,
    paymentId: string,
    tx: Tx,
  ): Promise<void>;

  /**
   * Finalizes a held payment atomically.
   * Writes ledger entries `HOLD_CAPTURED` (`held -total`), `FEE_CREDIT` (`available +serviceFee`
   * on the fee wallet), and `COMMISSION_CREDIT` (`available +agentCommission` on `agentAccountId`)
   * when an agent commission applies.
   */
  abstract captureHold(
    total: Money,
    paymentId: string,
    opts: {
      serviceFee: Money;
      agentCommission?: Money;
      agentAccountId?: string;
    },
    tx: Tx,
  ): Promise<void>;

  /**
   * Releases a held amount back to the customer's available balance on payment failure.
   * Writes ledger entry `HOLD_RELEASED` (`available +total`, `held -total`).
   */
  abstract releaseHold(
    accountId: string,
    total: Money,
    paymentId: string,
    tx: Tx,
  ): Promise<void>;
}
