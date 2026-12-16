/**
 * Shared error taxonomy. Pure TypeScript: no HTTP or framework imports.
 * `kind` is mapped to an HTTP status by the API layer (AllExceptionsFilter).
 * `code` is the stable, machine-readable identifier clients and tests rely on.
 */
export type ErrorKind =
  | 'BAD_REQUEST' //        400 - malformed input
  | 'UNAUTHENTICATED' //    401 - no / invalid / expired credentials
  | 'FORBIDDEN' //          403 - authenticated but wrong role
  | 'NOT_FOUND' //          404
  | 'CONFLICT' //           409 - duplicate / idempotency clash
  | 'BUSINESS_RULE'; //     422 - valid request, rejected by a business rule

export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly kind: ErrorKind,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ---- generic building blocks -------------------------------------------
export class BadRequestError extends DomainError {
  constructor(
    message: string,
    code = 'BAD_REQUEST',
    details?: Record<string, unknown>,
  ) {
    super(code, message, 'BAD_REQUEST', details);
  }
}
export class UnauthenticatedError extends DomainError {
  constructor(message = 'Authentication required', code = 'UNAUTHENTICATED') {
    super(code, message, 'UNAUTHENTICATED');
  }
}
export class ForbiddenError extends DomainError {
  constructor(
    message = 'You are not allowed to perform this action',
    code = 'FORBIDDEN',
  ) {
    super(code, message, 'FORBIDDEN');
  }
}
export class NotFoundError extends DomainError {
  constructor(
    message: string,
    code = 'NOT_FOUND',
    details?: Record<string, unknown>,
  ) {
    super(code, message, 'NOT_FOUND', details);
  }
}
export class ConflictError extends DomainError {
  constructor(
    message: string,
    code = 'CONFLICT',
    details?: Record<string, unknown>,
  ) {
    super(code, message, 'CONFLICT', details);
  }
}
export class BusinessRuleError extends DomainError {
  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(code, message, 'BUSINESS_RULE', details);
  }
}

// ---- specific errors that cross module boundaries ------------------------
export class InvalidMoneyError extends BadRequestError {
  constructor(message: string) {
    super(message, 'INVALID_MONEY');
  }
}

/** Thrown by Wallet.placeHold when available < amount. Payment maps it to REJECTED. */
export class InsufficientFundsError extends BusinessRuleError {
  constructor(available: string, required: string) {
    super('INSUFFICIENT_FUNDS', 'Insufficient funds in wallet', {
      available,
      required,
    });
  }
}

/** Manual block (support) or temporary velocity block (`blockedUntil` set). */
export class AccountBlockedError extends BusinessRuleError {
  constructor(blockedUntil?: Date) {
    super(
      'ACCOUNT_BLOCKED',
      blockedUntil ? 'Account is temporarily blocked' : 'Account is blocked',
      blockedUntil ? { blockedUntil: blockedUntil.toISOString() } : undefined,
    );
  }
}

export class BillerNotFoundError extends NotFoundError {
  constructor(billerId: string) {
    super(`Biller ${billerId} not found`, 'BILLER_NOT_FOUND', { billerId });
  }
}

export class ServiceNotFoundError extends NotFoundError {
  constructor(serviceId: string) {
    super(`Service ${serviceId} not found`, 'SERVICE_NOT_FOUND', { serviceId });
  }
}

export class BillerInactiveError extends BusinessRuleError {
  constructor(billerId: string) {
    super('BILLER_INACTIVE', 'Biller is not active', { billerId });
  }
}

export class ServiceInactiveError extends BusinessRuleError {
  constructor(serviceId: string) {
    super('SERVICE_INACTIVE', 'Service is not active', { serviceId });
  }
}

export class InvalidStateTransitionError extends BusinessRuleError {
  constructor(from: string, to: string) {
    super(
      'INVALID_STATE_TRANSITION',
      `Transition ${from} -> ${to} is not allowed`,
      { from, to },
    );
  }
}

/** Same idempotency key reused with a different payload. */
export class IdempotencyConflictError extends ConflictError {
  constructor() {
    super(
      'Idempotency key was already used with a different request',
      'IDEMPOTENCY_CONFLICT',
    );
  }
}

export class AmountOutOfRangeError extends BusinessRuleError {
  constructor(min: string, max: string, actual: string) {
    super('AMOUNT_OUT_OF_RANGE', 'Payment amount is outside allowed limits', {
      min,
      max,
      actual,
    });
  }
}

export class DailyLimitExceededError extends BusinessRuleError {
  constructor(limit: string, used: string, attempted: string) {
    super('DAILY_LIMIT_EXCEEDED', 'Daily payment limit would be exceeded', {
      limit,
      used,
      attempted,
    });
  }
}

export class VelocityBlockedError extends BusinessRuleError {
  constructor(blockedUntil: Date) {
    super(
      'VELOCITY_BLOCKED',
      'Account is temporarily blocked due to rapid payments',
      {
        blockedUntil: blockedUntil.toISOString(),
      },
    );
  }
}
