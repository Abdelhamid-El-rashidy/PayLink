import { Money } from '../../../common/domain/money';

export interface CardAuthorization {
  approved: boolean;
  reason?: string;
}

/**
 * Port for card authorisation. T3 ships a deterministic simulation; a real PSP adapter
 * can replace the binding without changing the top-up use case.
 */
export abstract class CardTopUpPort {
  abstract authorize(
    cardToken: string,
    amount: Money,
  ): Promise<CardAuthorization>;
}
