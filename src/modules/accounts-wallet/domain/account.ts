import { AccountType, VerificationLevel } from './enums';

export interface AccountState {
  id: string;
  type: AccountType;
  verificationLevel: VerificationLevel;
  blocked: boolean;
  blockedUntil: Date | null;
}

export class Account {
  private constructor(private readonly state: AccountState) {}

  static from(state: AccountState): Account {
    return new Account({ ...state });
  }

  get id(): string {
    return this.state.id;
  }

  get type(): AccountType {
    return this.state.type;
  }

  get verificationLevel(): VerificationLevel {
    return this.state.verificationLevel;
  }

  get blocked(): boolean {
    return this.state.blocked;
  }

  get blockedUntil(): Date | null {
    return this.state.blockedUntil;
  }

  isBlocked(now: Date): boolean {
    if (this.state.blocked) return true;
    return (
      this.state.blockedUntil !== null &&
      this.state.blockedUntil.getTime() > now.getTime()
    );
  }

  upgradeToVerified(): Account {
    if (this.state.verificationLevel === VerificationLevel.VERIFIED) {
      return this;
    }
    return new Account({
      ...this.state,
      verificationLevel: VerificationLevel.VERIFIED,
    });
  }

  block(): Account {
    return new Account({ ...this.state, blocked: true });
  }

  blockUntil(until: Date): Account {
    return new Account({ ...this.state, blockedUntil: until });
  }

  unblock(): Account {
    return new Account({ ...this.state, blocked: false, blockedUntil: null });
  }

  snapshot(): AccountState {
    return { ...this.state };
  }
}
