import { Account } from './account';
import { AccountType, VerificationLevel } from './enums';

const base = {
  id: 'acc-1',
  type: AccountType.CUSTOMER,
  verificationLevel: VerificationLevel.BASIC,
  blocked: false,
  blockedUntil: null,
};

describe('Account', () => {
  it('starts BASIC and upgrades exactly once to VERIFIED', () => {
    const account = Account.from(base);
    expect(account.verificationLevel).toBe(VerificationLevel.BASIC);

    const verified = account.upgradeToVerified();
    expect(verified.verificationLevel).toBe(VerificationLevel.VERIFIED);
    expect(account.verificationLevel).toBe(VerificationLevel.BASIC);
    expect(verified.upgradeToVerified()).toBe(verified);
  });

  it('treats a manual block as blocked at any time', () => {
    const account = Account.from({ ...base, blocked: true });
    expect(account.isBlocked(new Date('2026-12-14T10:00:00Z'))).toBe(true);
  });

  it('treats a temporary block as active only until it expires', () => {
    const now = new Date('2026-12-14T10:00:00Z');
    const until = new Date('2026-12-14T10:10:00Z');
    const account = Account.from({ ...base, blockedUntil: until });

    expect(account.isBlocked(now)).toBe(true);
    expect(account.isBlocked(until)).toBe(false);
    expect(account.isBlocked(new Date(until.getTime() + 1000))).toBe(false);
  });

  it('blocks manually, sets a temporary block and clears both on unblock', () => {
    const until = new Date('2026-12-14T10:10:00Z');
    const account = Account.from(base);

    expect(account.block().isBlocked(new Date('2026-12-14T09:00:00Z'))).toBe(
      true,
    );
    expect(account.blockUntil(until).blockedUntil).toEqual(until);

    const cleared = account.block().blockUntil(until).unblock();
    expect(cleared.snapshot()).toEqual({ ...base, blocked: false });
    expect(cleared.isBlocked(new Date('2026-12-14T09:00:00Z'))).toBe(false);
  });

  it('does not mutate the state it was created from', () => {
    const state = { ...base };
    const account = Account.from(state);
    account.upgradeToVerified().block().unblock();
    expect(state).toEqual(base);
  });
});
