export interface AccountContact {
  accountId: string;
  phone: string;
  email?: string;
}

export abstract class AccountContactPort {
  abstract getContact(accountId: string): Promise<AccountContact | null>;
}
