import {
  AccountBlockedError,
  BusinessRuleError,
  DomainError,
  IdempotencyConflictError,
  InsufficientFundsError,
  InvalidStateTransitionError,
  NotFoundError,
} from './errors';

describe('DomainError taxonomy', () => {
  it('carries code, kind and details and keeps instanceof working', () => {
    const e = new InsufficientFundsError('10.00', '352.50');
    expect(e).toBeInstanceOf(DomainError);
    expect(e).toBeInstanceOf(BusinessRuleError);
    expect(e.code).toBe('INSUFFICIENT_FUNDS');
    expect(e.kind).toBe('BUSINESS_RULE');
    expect(e.details).toEqual({ available: '10.00', required: '352.50' });
    expect(e.name).toBe('InsufficientFundsError');
  });

  it('blocked account error exposes the unblock time only for temporary blocks', () => {
    expect(new AccountBlockedError().details).toBeUndefined();
    const until = new Date('2026-12-14T10:10:00Z');
    expect(new AccountBlockedError(until).details).toEqual({
      blockedUntil: until.toISOString(),
    });
  });

  it('maps cases to the expected kinds', () => {
    expect(new InvalidStateTransitionError('COMPLETED', 'FAILED').kind).toBe(
      'BUSINESS_RULE',
    );
    expect(new IdempotencyConflictError().kind).toBe('CONFLICT');
    expect(new NotFoundError('x').kind).toBe('NOT_FOUND');
  });
});
