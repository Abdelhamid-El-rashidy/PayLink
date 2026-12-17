import { Clock } from '../../../common/domain/clock';
import { Money } from '../../../common/domain/money';
import {
  AccountBlockedError,
  AmountOutOfRangeError,
  DailyLimitExceededError,
  VelocityBlockedError,
} from '../../../common/domain/errors';
import { LimitsConfig } from '../../../config/limits.config';
import { VerificationLevel } from '../../accounts-wallet';
import { AccountSecurityPort, PaymentStatsPort } from './fraud-ports';
import { PaymentValidationService } from './payment-validation.service';

class FixedClock extends Clock {
  constructor(private readonly value: Date) {
    super();
  }
  now(): Date {
    return new Date(this.value);
  }
}

describe('PaymentValidationService', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const limits: LimitsConfig = {
    dailyLimit: jest.fn(async (level: VerificationLevel) =>
      Money.of(level === VerificationLevel.VERIFIED ? '30000' : '5000'),
    ),
    minSinglePayment: jest.fn(async () => Money.of('5')),
    maxSinglePayment: jest.fn(async () => Money.of('10000')),
  } as unknown as LimitsConfig;

  function make(
    accounts: Partial<AccountSecurityPort> = {},
    stats: Partial<PaymentStatsPort> = {},
  ) {
    const accountPort: AccountSecurityPort = {
      getSecurityState: jest.fn().mockResolvedValue({
        status: 'ACTIVE',
        blockedUntil: null,
        verificationLevel: VerificationLevel.BASIC,
      }),
      blockUntil: jest.fn().mockResolvedValue(undefined),
      ...accounts,
    };
    const statsPort: PaymentStatsPort = {
      sumCompletedToday: jest.fn().mockResolvedValue(Money.zero()),
      countFundsHeldSince: jest.fn().mockResolvedValue(0),
      ...stats,
    };
    return {
      service: new PaymentValidationService(
        limits,
        accountPort,
        statsPort,
        new FixedClock(now),
      ),
      accountPort,
      statsPort,
    };
  }

  it('accepts a payment within bounds and limits', async () => {
    const { service } = make();
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('300.00') }),
    ).resolves.toBeUndefined();
  });

  it('rejects blocked accounts', async () => {
    const { service } = make({
      getSecurityState: jest.fn().mockResolvedValue({
        status: 'BLOCKED',
        blockedUntil: null,
        verificationLevel: VerificationLevel.BASIC,
      }),
    });
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('10.00') }),
    ).rejects.toBeInstanceOf(AccountBlockedError);
  });

  it('rejects active accounts still inside blockedUntil window', async () => {
    const { service } = make({
      getSecurityState: jest.fn().mockResolvedValue({
        status: 'ACTIVE',
        blockedUntil: new Date('2026-12-14T10:05:00Z'),
        verificationLevel: VerificationLevel.BASIC,
      }),
    });
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('10.00') }),
    ).rejects.toBeInstanceOf(AccountBlockedError);
  });

  it('rejects amounts outside single-payment bounds', async () => {
    const { service } = make();
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('4.99') }),
    ).rejects.toBeInstanceOf(AmountOutOfRangeError);
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('10000.01') }),
    ).rejects.toBeInstanceOf(AmountOutOfRangeError);
  });

  it('rejects when daily limit would be exceeded (basic)', async () => {
    const { service } = make(
      {},
      { sumCompletedToday: jest.fn().mockResolvedValue(Money.of('4800.00')) },
    );
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('300.00') }),
    ).rejects.toBeInstanceOf(DailyLimitExceededError);
  });

  it('blocks and rejects on velocity violation when tx is provided', async () => {
    const { service, accountPort } = make(
      {},
      { countFundsHeldSince: jest.fn().mockResolvedValue(5) },
    );
    const tx = {} as any;
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('10.00') }, tx),
    ).rejects.toBeInstanceOf(VelocityBlockedError);
    expect(accountPort.blockUntil).toHaveBeenCalledWith(
      'a1',
      new Date('2026-12-14T10:10:00Z'),
      'VELOCITY_LIMIT',
      tx,
    );
  });

  it('rejects a velocity violation explicitly when tx is missing', async () => {
    const { service, accountPort } = make(
      {},
      { countFundsHeldSince: jest.fn().mockResolvedValue(5) },
    );
    await expect(
      service.assertPayable({ accountId: 'a1', total: Money.of('10.00') }),
    ).rejects.toEqual(
      expect.objectContaining({
        code: 'MISSING_TRANSACTION',
        name: 'BadRequestError',
      }),
    );
    expect(accountPort.blockUntil).not.toHaveBeenCalled();
  });
});
