/** Enums exactly as spelled in the domain class diagram (docs/design/domain-class.puml). */
export enum AccountType {
  CUSTOMER = 'CUSTOMER',
  AGENT = 'AGENT',
}

export enum VerificationLevel {
  BASIC = 'BASIC',
  VERIFIED = 'VERIFIED',
}

export enum LedgerEntryType {
  TOP_UP = 'TOP_UP',
  HOLD_PLACED = 'HOLD_PLACED',
  HOLD_CAPTURED = 'HOLD_CAPTURED',
  HOLD_RELEASED = 'HOLD_RELEASED',
  FEE_CREDIT = 'FEE_CREDIT',
  COMMISSION_CREDIT = 'COMMISSION_CREDIT',
  REFUND = 'REFUND',
}
