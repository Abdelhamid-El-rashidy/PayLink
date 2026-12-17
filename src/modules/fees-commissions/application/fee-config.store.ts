import { Tx } from '../../../common/infrastructure/unit-of-work';
import { FeeRule } from '../domain/fee-calculator';
import { PromotionWindow } from '../domain/promotion';
import { ServiceType } from './fee-policy.port';

export interface ConfigActor {
  id: string;
  role: string;
}

export interface StoredFeeRule {
  serviceType: ServiceType;
  billerId: string | null;
  rule: FeeRule;
}

export abstract class FeeConfigStore {
  abstract getRuleFor(
    serviceType: ServiceType,
    billerId: string,
  ): Promise<FeeRule>;
  abstract getPromotion(
    billerId: string,
    onCairoDate: string,
  ): Promise<PromotionWindow | null>;
  abstract listRules(): Promise<StoredFeeRule[]>;
  abstract listPromotions(): Promise<PromotionWindow[]>;
  abstract setRule(
    serviceType: ServiceType,
    billerId: string | null,
    rule: FeeRule,
    actor: ConfigActor,
    tx: Tx,
  ): Promise<void>;
  abstract setPromotion(
    promotion: PromotionWindow,
    actor: ConfigActor,
    tx: Tx,
  ): Promise<void>;
}
