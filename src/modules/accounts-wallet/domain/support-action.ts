import { BadRequestError } from '../../../common/domain/errors';

export const SUPPORT_BLOCK_ACTION = 'ACCOUNT_SUPPORT_BLOCKED' as const;
export const SUPPORT_UNBLOCK_ACTION = 'ACCOUNT_SUPPORT_UNBLOCKED' as const;
export type SupportAccountAction =
  | typeof SUPPORT_BLOCK_ACTION
  | typeof SUPPORT_UNBLOCK_ACTION;

export const SUPPORT_REASON_MAX_LENGTH = 500;
export const SUPPORT_REFERENCE_MAX_LENGTH = 200;

function normalizeRequired(
  value: string | undefined | null,
  maxLength: number,
  code: string,
  field: string,
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestError(`${field} must be a non-blank string`, code);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new BadRequestError(
      `${field} must be at most ${maxLength} characters`,
      code,
    );
  }
  return trimmed;
}

/** US-28: a support block always needs a reason; an unblock may record one too. */
export function requireSupportReason(
  reason: string | undefined | null,
): string {
  return normalizeRequired(
    reason,
    SUPPORT_REASON_MAX_LENGTH,
    'INVALID_SUPPORT_REASON',
    'reason',
  );
}

/** A caller-supplied ticket reference is optional; the service generates one when absent. */
export function normalizeSupportReference(
  referenceId: string | undefined | null,
): string | undefined {
  if (referenceId === undefined || referenceId === null) return undefined;
  return normalizeRequired(
    referenceId,
    SUPPORT_REFERENCE_MAX_LENGTH,
    'INVALID_SUPPORT_REFERENCE',
    'referenceId',
  );
}
