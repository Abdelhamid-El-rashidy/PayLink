import { cairoDateKey } from '../../../common/domain/cairo-time';

export interface PromotionWindow {
  billerId: string;
  startDate: string;
  endDate: string;
  active: boolean;
}

export function isPromotionActive(
  promotion: PromotionWindow | null | undefined,
  billerId: string,
  now: Date,
): boolean {
  if (!promotion || !promotion.active) return false;
  if (promotion.billerId !== billerId) return false;
  const day = cairoDateKey(now);
  return promotion.startDate <= day && day <= promotion.endDate;
}
