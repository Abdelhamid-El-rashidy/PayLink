export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_CODE_LENGTH = 6;

export interface OtpChallengeState {
  codeHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  attempts: number;
}

export function otpExpiryTimestamp(now: Date): number {
  return now.getTime() + OTP_TTL_MS;
}

export class OtpChallenge {
  private constructor(private readonly state: OtpChallengeState) {}

  static from(state: OtpChallengeState): OtpChallenge {
    return new OtpChallenge({ ...state });
  }

  get attempts(): number {
    return this.state.attempts;
  }

  isExpired(now: Date): boolean {
    return this.state.expiresAt.getTime() <= now.getTime();
  }

  isExhausted(): boolean {
    return this.state.attempts >= OTP_MAX_ATTEMPTS;
  }

  isConsumed(): boolean {
    return this.state.consumedAt !== null;
  }

  canConfirm(now: Date): boolean {
    return !this.isConsumed() && !this.isExpired(now) && !this.isExhausted();
  }

  remainingAttempts(): number {
    return Math.max(0, OTP_MAX_ATTEMPTS - this.state.attempts);
  }
}
