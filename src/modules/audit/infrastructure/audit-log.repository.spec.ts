import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditRecordInput } from '../domain/audit-record.types';
import { AuditLogEntity } from './audit-log.entity';
import { AuditLogRepository } from './audit-log.repository';

describe('AuditLogRepository', () => {
  it('maps every audit field inside the caller transaction', async () => {
    const input: AuditRecordInput = {
      actorId: 'credential-support',
      actorRole: 'SUPPORT',
      action: 'ACCOUNT_SUPPORT_BLOCKED',
      entityType: 'account',
      entityId: 'acc-1',
      oldValue: { blocked: false },
      newValue: { blocked: true },
      reason: 'suspected fraud',
      referenceId: 'TICKET-42',
    };
    const saved = { id: 'audit-1' };
    const create = jest.fn().mockReturnValue(saved);
    const save = jest.fn().mockResolvedValue(saved);
    const getRepository = jest.fn().mockReturnValue({ create, save });
    const tx = { getRepository } as unknown as Tx;
    const repository = new AuditLogRepository({} as never);

    await repository.insert(input, tx);

    expect(getRepository).toHaveBeenCalledWith(AuditLogEntity);
    expect(create).toHaveBeenCalledWith({
      actorId: 'credential-support',
      actorRole: 'SUPPORT',
      action: 'ACCOUNT_SUPPORT_BLOCKED',
      entityType: 'account',
      entityId: 'acc-1',
      oldValue: { blocked: false },
      newValue: { blocked: true },
      reason: 'suspected fraud',
      referenceId: 'TICKET-42',
    });
    expect(save).toHaveBeenCalledWith(saved);
  });

  it('stores nulls for absent optional fields', async () => {
    const create = jest.fn().mockReturnValue({ id: 'audit-2' });
    const save = jest.fn();
    const tx = {
      getRepository: jest.fn().mockReturnValue({ create, save }),
    } as unknown as Tx;
    const repository = new AuditLogRepository({} as never);

    await repository.insert(
      {
        actorId: 'system',
        actorRole: 'SYSTEM',
        action: 'ACCOUNT_BLOCKED',
        entityType: 'account',
        entityId: 'acc-1',
      },
      tx,
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        oldValue: null,
        newValue: null,
        reason: null,
        referenceId: null,
      }),
    );
  });
});
