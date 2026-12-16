import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Money } from '../../../common/domain/money';
import { FeeRule } from '../domain/fee-calculator';
import { PromotionWindow } from '../domain/promotion';
import { FeeConfigStore } from '../application/fee-config.store';
import { ServiceType } from '../application/fee-policy.port';
import { FeeRuleEntity } from './fee-rule.entity';
import { PromotionEntity } from './promotion.entity';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { EntityManager } from 'typeorm';

@Injectable()
export class DbFeeConfigStore extends FeeConfigStore {
  constructor(
    @InjectRepository(FeeRuleEntity)
    private readonly rules: Repository<FeeRuleEntity>,
    @InjectRepository(PromotionEntity)
    private readonly promos: Repository<PromotionEntity>,
  ) {
    super();
  }

  async getRuleFor(
    serviceType: ServiceType,
    billerId: string,
  ): Promise<FeeRule> {
    // Prefer biller-specific rule, else service-type global (billerId null)
    const specific = await this.rules.findOne({
      where: { billerId, serviceType },
      order: { updatedAt: 'DESC' },
    });
    if (specific) return this.toRule(specific);
    const globalRule = await this.rules.findOne({
      where: { billerId: null as unknown as string, serviceType },
      order: { updatedAt: 'DESC' },
    });
    if (globalRule) return this.toRule(globalRule);
    // Defaults (per p2-plan)
    return this.defaultRule(serviceType);
  }

  private defaultRule(serviceType: ServiceType): FeeRule {
    if (serviceType === 'ELECTRICITY' || serviceType === 'WATER') {
      return { kind: 'FIXED', amount: Money.of('2.50') };
    }
    if (serviceType === 'MOBILE_TOPUP') {
      return {
        kind: 'PERCENT_WITH_MIN',
        ratePercent: '1.5',
        minimum: Money.of('1.00'),
      };
    }
    return {
      kind: 'TIERED_FLAT',
      tiers: [
        { upToInclusive: Money.of('200.00'), fee: Money.of('2.00') },
        { upToInclusive: null, fee: Money.of('4.00') },
      ],
    };
  }

  private toRule(e: FeeRuleEntity): FeeRule {
    if (e.kind === 'FIXED') {
      return { kind: 'FIXED', amount: e.fixedAmount ?? Money.of('0.00') };
    }
    if (e.kind === 'PERCENT_WITH_MIN') {
      return {
        kind: 'PERCENT_WITH_MIN',
        ratePercent: e.ratePercent ?? '0',
        minimum: e.minFee ?? Money.of('0.00'),
      };
    }
    const tiers = (e.tiersJson || []).map((t) => ({
      upToInclusive:
        t.upToInclusive === null ? null : Money.of(t.upToInclusive),
      fee: Money.of(t.fee),
    }));
    return { kind: 'TIERED_FLAT', tiers };
  }

  async getPromotion(
    billerId: string,
    onCairoDate: string,
  ): Promise<PromotionWindow | null> {
    const p = await this.promos
      .createQueryBuilder('p')
      .where('p.biller_id = :billerId', { billerId })
      .andWhere('p.active = true')
      .andWhere('p.start_date <= :d', { d: onCairoDate })
      .andWhere('p.end_date >= :d', { d: onCairoDate })
      .orderBy('p.start_date', 'DESC')
      .getOne();
    if (!p) return null;
    return {
      billerId: p.billerId,
      startDate: p.startDate,
      endDate: p.endDate,
      active: p.active,
    };
  }

  async setRule(
    serviceType: ServiceType,
    billerId: string | null,
    rule: FeeRule,
    _actorId: string,
    tx: Tx,
  ): Promise<void> {
    const em = tx as EntityManager;
    const repo = em.getRepository(FeeRuleEntity);
    const entity = repo.create({
      serviceType,
      billerId,
      kind: rule.kind,
      fixedAmount: rule.kind === 'FIXED' ? rule.amount : null,
      ratePercent: rule.kind === 'PERCENT_WITH_MIN' ? rule.ratePercent : null,
      minFee: rule.kind === 'PERCENT_WITH_MIN' ? rule.minimum : null,
      tiersJson:
        rule.kind === 'TIERED_FLAT'
          ? rule.tiers.map((t) => ({
              upToInclusive: t.upToInclusive
                ? t.upToInclusive.toString()
                : null,
              fee: t.fee.toString(),
            }))
          : null,
    });
    await repo.save(entity);
  }

  async setPromotion(
    promotion: PromotionWindow,
    _actorId: string,
    tx: Tx,
  ): Promise<void> {
    const em = tx as EntityManager;
    const repo = em.getRepository(PromotionEntity);
    const entity = repo.create({
      billerId: promotion.billerId,
      startDate: promotion.startDate,
      endDate: promotion.endDate,
      feeOverride: Money.zero(),
      active: promotion.active,
    });
    await repo.save(entity);
  }
}
