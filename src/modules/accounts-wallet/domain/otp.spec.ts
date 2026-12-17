import {
  OTP_CODE_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  OtpChallenge,
  otpExpiryTimestamp,
} from './otp';

const now = new Date('2026-12-14T10:00:00Z');
const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
const base = {
  codeHash: 'a'.repeat(64),
  expiresAt,
  consumedAt: null,
  attempts: 0,
};

describe('OtpChallenge', () => {
  it('derives a five minute expiry from the supplied clock time', () => {
    expect(OTP_TTL_MS).toBe(5 * 60 * 1000);
    expect(otpExpiryTimestamp(now)).toBe(expiresAt.getTime());
  });

  it('is usable when fresh, unconsumed and below the attempt limit', () => {
    const otp = OtpChallenge.from(base);
    expect(otp.isExpired(now)).toBe(false);
    expect(otp.isExhausted()).toBe(false);
    expect(otp.isConsumed()).toBe(false);
    expect(otp.canConfirm(now)).toBe(true);
    expect(otp.remainingAttempts()).toBe(OTP_MAX_ATTEMPTS);
  });

  it('expires exactly at the deadline', () => {
    const otp = OtpChallenge.from(base);
    expect(otp.isExpired(expiresAt)).toBe(true);
    expect(otp.canConfirm(expiresAt)).toBe(false);
  });

  it('is exhausted after the maximum number of wrong attempts', () => {
    const otp = OtpChallenge.from({
      ...base,
      attempts: OTP_MAX_ATTEMPTS - 1,
    });
    expect(otp.isExhausted()).toBe(false);
    expect(
      OtpChallenge.from({ ...base, attempts: OTP_MAX_ATTEMPTS }).isExhausted(),
    ).toBe(true);
    expect(
      OtpChallenge.from({ ...base, attempts: OTP_MAX_ATTEMPTS + 1 }).canConfirm(
        now,
      ),
    ).toBe(false);
  });

  it('cannot be replayed after consumption', () => {
    const otp = OtpChallenge.from({
      ...base,
      consumedAt: new Date(now.getTime() + 1000),
    });
    expect(otp.isConsumed()).toBe(true);
    expect(otp.canConfirm(now)).toBe(false);
  });

  it('keeps the six digit code policy in one place', () => {
    expect(OTP_CODE_LENGTH).toBe(6);
    expect(OTP_MAX_ATTEMPTS).toBe(5);
  });
});
