import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditLogService } from '../../audit';
import {
  ConfigActor,
  FeeConfigStore,
  StoredFeeRule,
} from '../application/fee-config.store';
import { ServiceType } from '../application/fee-policy.port';
import { FeeRule } from '../domain/fee-calculator';
import { PromotionWindow } from '../domain/promotion';
import { FeeRuleEntity } from './fee-rule.entity';
import { PromotionEntity } from './promotion.entity';

const SERVICE_TYPES: ServiceType[] = [
  'ELECTRICITY',
  'WATER',
  'MOBILE_TOPUP',
  'INTERNET',
];

@Injectable()
export class DbFeeConfigStore extends FeeConfigStore {
  constructor(
    @InjectRepository(FeeRuleEntity)
    private readonly rules: Repository<FeeRuleEntity>,
    @InjectRepository(PromotionEntity)
    private readonly promos: Repository<PromotionEntity>,
    private readonly audit: AuditLogService,
  ) {
    super();
  }

  async getRuleFor(
    serviceType: ServiceType,
    billerId: string,
  ): Promise<FeeRule> {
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
    return this.defaultRule(serviceType);
  }

  async listRules(): Promise<StoredFeeRule[]> {
    const rows = await this.rules.find();
    const stored = rows.map((row) => ({
      serviceType: row.serviceType as ServiceType,
      billerId: row.billerId,
      rule: this.toRule(row),
    }));
    for (const serviceType of SERVICE_TYPES) {
      if (
        !stored.some(
          (item) => item.billerId === null && item.serviceType === serviceType,
        )
      ) {
        stored.push({
          serviceType,
          billerId: null,
          rule: this.defaultRule(serviceType),
        });
      }
    }
    return stored;
  }

  async listPromotions(): Promise<PromotionWindow[]> {
    const rows = await this.promos.find();
    return rows.map((p) => ({
      billerId: p.billerId,
      startDate: p.startDate,
      endDate: p.endDate,
      active: p.active,
    }));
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
    actor: ConfigActor,
    tx: Tx,
  ): Promise<void> {
    const repo = (tx as EntityManager).getRepository(FeeRuleEntity);
    const existing = await repo.findOne({
      where: {
        billerId: billerId ?? (null as unknown as string),
        serviceType,
      },
    });
    const oldValue = existing ? this.toRule(existing) : null;
    const entity =
      existing ??
      repo.create({
        serviceType,
        billerId,
      });
    entity.serviceType = serviceType;
    entity.billerId = billerId;
    entity.kind = rule.kind;
    entity.fixedAmount = rule.kind === 'FIXED' ? rule.amount : null;
    entity.ratePercent =
      rule.kind === 'PERCENT_WITH_MIN' ? rule.ratePercent : null;
    entity.minFee = rule.kind === 'PERCENT_WITH_MIN' ? rule.minimum : null;
    entity.tiersJson =
      rule.kind === 'TIERED_FLAT'
        ? rule.tiers.map((tier) => ({
            upToInclusive: tier.upToInclusive
              ? tier.upToInclusive.toString()
              : null,
            fee: tier.fee.toString(),
          }))
        : null;
    const saved = await repo.save(entity);
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'FEE_RULE_CHANGED',
        entityType: 'FeeRule',
        entityId: saved.id,
        oldValue,
        newValue: this.toRule(saved),
        reason: 'ADMIN_CONFIG',
      },
      tx,
    );
  }

  async setPromotion(
    promotion: PromotionWindow,
    actor: ConfigActor,
    tx: Tx,
  ): Promise<void> {
    if (promotion.startDate > promotion.endDate) {
      throw new BadRequestError(
        'startDate must be <= endDate',
        'INVALID_PROMOTION_WINDOW',
      );
    }
    const repo = (tx as EntityManager).getRepository(PromotionEntity);
    const existing = await repo.findOne({
      where: {
        billerId: promotion.billerId,
        startDate: promotion.startDate,
        endDate: promotion.endDate,
      },
    });
    const oldValue = existing
      ? {
          billerId: existing.billerId,
          startDate: existing.startDate,
          endDate: existing.endDate,
          active: existing.active,
        }
      : null;
    const entity =
      existing ??
      repo.create({
        billerId: promotion.billerId,
        startDate: promotion.startDate,
        endDate: promotion.endDate,
      });
    entity.active = promotion.active;
    entity.feeOverride = Money.zero();
    const saved = await repo.save(entity);
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'PROMOTION_CHANGED',
        entityType: 'Promotion',
        entityId: saved.id,
        oldValue,
        newValue: {
          billerId: saved.billerId,
          startDate: saved.startDate,
          endDate: saved.endDate,
          active: saved.active,
        },
        reason: 'ADMIN_CONFIG',
      },
      tx,
    );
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

  private toRule(entity: FeeRuleEntity): FeeRule {
    if (entity.kind === 'FIXED') {
      if (!entity.fixedAmount) {
        throw new BadRequestError(
          'Persisted fixed fee rule has no amount',
          'INVALID_FEE_RULE',
        );
      }
      return { kind: 'FIXED', amount: entity.fixedAmount };
    }
    if (entity.kind === 'PERCENT_WITH_MIN') {
      if (!entity.ratePercent || !entity.minFee) {
        throw new BadRequestError(
          'Persisted percentage fee rule is incomplete',
          'INVALID_FEE_RULE',
        );
      }
      return {
        kind: 'PERCENT_WITH_MIN',
        ratePercent: entity.ratePercent,
        minimum: entity.minFee,
      };
    }
    if (entity.kind !== 'TIERED_FLAT' || !entity.tiersJson?.length) {
      throw new BadRequestError(
        'Persisted fee rule is invalid',
        'INVALID_FEE_RULE',
      );
    }
    return {
      kind: 'TIERED_FLAT',
      tiers: entity.tiersJson.map((tier) => ({
        upToInclusive:
          tier.upToInclusive === null ? null : Money.of(tier.upToInclusive),
        fee: Money.of(tier.fee),
      })),
    };
  }
}
