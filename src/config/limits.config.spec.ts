import { fakeConfig } from '../common/testing/fake-config';
import { VerificationLevel } from '../modules/accounts-wallet/domain/enums';
import { EnvLimitsConfig } from './limits.config';

describe('EnvLimitsConfig', () => {
  const limits = new EnvLimitsConfig(
    fakeConfig({
      DAILY_LIMIT_BASIC: '5000',
      DAILY_LIMIT_VERIFIED: '30000',
      MIN_SINGLE_PAYMENT: '5',
      MAX_SINGLE_PAYMENT: '10000',
    }),
  );

  it('returns the daily limit per verification level as Money', async () => {
    expect((await limits.dailyLimit(VerificationLevel.BASIC)).toString()).toBe(
      '5000.00',
    );
    expect(
      (await limits.dailyLimit(VerificationLevel.VERIFIED)).toString(),
    ).toBe('30000.00');
  });

  it('returns single payment bounds', async () => {
    expect((await limits.minSinglePayment()).toString()).toBe('5.00');
    expect((await limits.maxSinglePayment()).toString()).toBe('10000.00');
  });
});
