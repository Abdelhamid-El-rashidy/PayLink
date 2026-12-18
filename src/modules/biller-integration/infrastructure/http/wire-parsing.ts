import { Money } from '../../../../common/domain/money';
import { BillerProtocolError } from '../../domain/biller-errors';
import { BillerHttpResponse } from './biller-http.client';

export function parseJsonBody<T>(
  response: BillerHttpResponse,
  acceptedStatuses: number[],
): T {
  if (!acceptedStatuses.includes(response.status)) {
    throw new BillerProtocolError(
      `Unexpected biller HTTP status ${response.status}`,
    );
  }
  try {
    return JSON.parse(response.body) as T;
  } catch {
    throw new BillerProtocolError('Biller returned a body that is not JSON');
  }
}

export function parseMoney(value: unknown): Money {
  try {
    return Money.of(value as string);
  } catch {
    throw new BillerProtocolError(
      `Biller returned an invalid amount: ${String(value)}`,
    );
  }
}

export function parseInstant(value: unknown): Date {
  const instant = new Date(String(value));
  if (Number.isNaN(instant.getTime())) {
    throw new BillerProtocolError(
      `Biller returned an invalid timestamp: ${String(value)}`,
    );
  }
  return instant;
}

export function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}
