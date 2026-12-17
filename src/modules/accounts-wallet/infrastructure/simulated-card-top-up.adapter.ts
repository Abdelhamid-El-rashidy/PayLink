import { Injectable } from '@nestjs/common';
import { Money } from '../../../common/domain/money';
import {
  CardAuthorization,
  CardTopUpPort,
} from '../application/card-top-up.port';
import { cardApproved } from '../domain/top-up';

/**
 * Deterministic simulation for T3: a token ending in 0002 (or "DECLINE") is refused.
 * Swap this binding for a PSP adapter without touching the top-up use case.
 */
@Injectable()
export class SimulatedCardTopUpAdapter extends CardTopUpPort {
  async authorize(
    cardToken: string,
    _amount: Money,
  ): Promise<CardAuthorization> {
    return cardApproved(cardToken)
      ? { approved: true }
      : { approved: false, reason: 'CARD_DECLINED' };
  }
}
