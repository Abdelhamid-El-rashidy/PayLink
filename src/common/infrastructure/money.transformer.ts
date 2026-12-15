import { ValueTransformer } from 'typeorm';
import { Money } from '../domain/money';

/**
 * Use on every money column:
 *   @Column({ type: 'numeric', precision: 18, scale: 2, transformer: moneyTransformer })
 * pg returns numeric as a string, so no float conversion ever happens.
 */
export const moneyTransformer: ValueTransformer = {
  to: (value?: Money | null): string | null | undefined =>
    value === undefined || value === null
      ? (value as null | undefined)
      : value.toString(),
  from: (value?: string | null): Money | null | undefined =>
    value === undefined || value === null
      ? (value as null | undefined)
      : Money.of(value),
};
