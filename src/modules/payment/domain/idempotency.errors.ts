import { ConflictError } from '../../../common/domain/errors';

export class IdempotencyInProgressError extends ConflictError {
  constructor() {
    super('request in progress, retry shortly', 'IDEMPOTENCY_IN_PROGRESS');
  }
}

export class IdempotencyConflictError extends ConflictError {
  constructor() {
    super(
      'idempotency key reused with a different payload',
      'IDEMPOTENCY_CONFLICT',
    );
  }
}
