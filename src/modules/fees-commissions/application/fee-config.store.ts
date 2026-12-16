import { Tx } from '../../../common/infrastructure/unit-of-work';
import { FeeRule } from '../domain/fee-calculator';
import { PromotionWindow } from '../domain/promotion';
import { ServiceType } from './fee-policy.port';

export abstract class FeeConfigStore {
  abstract getRuleFor(
    serviceType: ServiceType,
    billerId: string,
  ): Promise<FeeRule>;
  abstract getPromotion(
    billerId: string,
    onCairoDate: string,
  ): Promise<PromotionWindow | null>;
  abstract setRule(
    serviceType: ServiceType,
    billerId: string | null,
    rule: FeeRule,
    actorId: string,
    tx: Tx,
  ): Promise<void>;
  abstract setPromotion(
    promotion: PromotionWindow,
    actorId: string,
    tx: Tx,
  ): Promise<void>;
}
