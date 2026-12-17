import { createHash } from 'node:crypto';

export type IdempotencyStatus = 'IN_PROGRESS' | 'COMPLETED';

export interface IdempotencyRecordView {
  requestHash: string;
  status: IdempotencyStatus;
  expiresAt: Date;
  paymentId: string | null;
}

export type IdempotencyDecision =
  'PROCEED' | 'REPLAY' | 'IN_PROGRESS' | 'CONFLICT';

export const IDEMPOTENCY_TTL_HOURS = 24;

const MS_PER_HOUR = 60 * 60 * 1000;

export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }

  if (Array.isArray(value)) {
    const items = value.map((item) =>
      item === undefined ? 'null' : canonicalize(item),
    );
    return `[${items.join(',')}]`;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const entries: string[] = [];

  for (const key of keys) {
    const prop = record[key];
    if (
      prop === undefined ||
      typeof prop === 'function' ||
      typeof prop === 'symbol'
    ) {
      continue;
    }
    entries.push(`${JSON.stringify(key)}:${canonicalize(prop)}`);
  }

  return `{${entries.join(',')}}`;
}

export function hashRequest(body: unknown): string {
  return createHash('sha256').update(canonicalize(body)).digest('hex');
}

export function decide(
  existing: IdempotencyRecordView | null,
  incomingHash: string,
  now: Date,
): IdempotencyDecision {
  if (existing === null) {
    return 'PROCEED';
  }

  if (existing.expiresAt.getTime() <= now.getTime()) {
    return 'PROCEED';
  }

  if (existing.requestHash !== incomingHash) {
    return 'CONFLICT';
  }

  if (existing.status === 'COMPLETED') {
    return 'REPLAY';
  }

  return 'IN_PROGRESS';
}

export function computeExpiry(now: Date): Date {
  return new Date(now.getTime() + IDEMPOTENCY_TTL_HOURS * MS_PER_HOUR);
}
