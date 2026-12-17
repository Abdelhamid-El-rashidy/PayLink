import {
  BusinessRuleError,
  NotFoundError,
} from '../../../common/domain/errors';

export class BillNotFoundError extends NotFoundError {
  constructor(billerId?: string, subscriberRef?: string) {
    const details =
      billerId !== undefined || subscriberRef !== undefined
        ? {
            ...(billerId !== undefined ? { billerId } : {}),
            ...(subscriberRef !== undefined ? { subscriberRef } : {}),
          }
        : undefined;
    super('Bill not found', 'BILL_NOT_FOUND', details);
  }
}

export class BillerTimeoutError extends BusinessRuleError {
  constructor(billerId?: string) {
    super(
      'BILLER_TIMEOUT',
      billerId ? `Biller ${billerId} timed out` : 'Biller request timed out',
      billerId !== undefined ? { billerId } : undefined,
    );
  }
}
