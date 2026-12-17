import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditLogService } from '../../audit';
import { FeeRuleEntity } from './fee-rule.entity';
import { DbFeeConfigStore } from './db-fee-config.store';

describe('DbFeeConfigStore admin writes', () => {
  function make() {
    const rules = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: 'rule-1' })),
    };
    const promos = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: 'promo-1' })),
      createQueryBuilder: jest.fn(),
    };
    const audit = { record: jest.fn() } as unknown as AuditLogService;
    const tx = {
      getRepository: jest.fn((entity) =>
        entity === FeeRuleEntity ? rules : promos,
      ),
    } as unknown as Tx;
    const store = new DbFeeConfigStore(rules as never, promos as never, audit);
    return { store, rules, promos, audit, tx };
  }

  it('audits fee rule changes with actor, old and new values', async () => {
    const { store, audit, tx } = make();
    await store.setRule(
      'ELECTRICITY',
      null,
      { kind: 'FIXED', amount: Money.of('2.50') },
      { id: 'admin-1', role: 'ADMIN' },
      tx,
    );

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin-1',
        actorRole: 'ADMIN',
        action: 'FEE_RULE_CHANGED',
        entityType: 'FeeRule',
        entityId: 'rule-1',
        oldValue: null,
        reason: 'ADMIN_CONFIG',
      }),
      tx,
    );
  });

  it('audits promotion changes and rejects an inverted window', async () => {
    const { store, audit, tx } = make();
    const actor = { id: 'admin-1', role: 'ADMIN' };

    await store.setPromotion(
      {
        billerId: 'biller-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        active: true,
      },
      actor,
      tx,
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PROMOTION_CHANGED',
        entityType: 'Promotion',
        entityId: 'promo-1',
        oldValue: null,
      }),
      tx,
    );

    await expect(
      store.setPromotion(
        {
          billerId: 'biller-1',
          startDate: '2026-12-31',
          endDate: '2026-12-01',
          active: true,
        },
        actor,
        tx,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_PROMOTION_WINDOW' });
  });

  it('includes default fee rules when listing config', async () => {
    const { store } = make();
    const rules = await store.listRules();
    expect(rules).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          serviceType: 'ELECTRICITY',
          billerId: null,
          rule: expect.objectContaining({ kind: 'FIXED' }),
        }),
      ]),
    );
  });
});
