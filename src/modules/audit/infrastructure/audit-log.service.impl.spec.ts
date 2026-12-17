import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditRecordInput } from '../domain/audit-record.types';
import { AuditLogRepository } from './audit-log.repository';
import { AuditLogServiceImpl } from './audit-log.service.impl';

const tx = { marker: 'tx' } as unknown as Tx;

const input: AuditRecordInput = {
  actorId: 'credential-support',
  actorRole: 'SUPPORT',
  action: 'ACCOUNT_SUPPORT_UNBLOCKED',
  entityType: 'account',
  entityId: 'acc-1',
  reason: 'case resolved',
};

describe('AuditLogServiceImpl', () => {
  it('delegates the record to the repository with the required transaction', async () => {
    const repo = { insert: jest.fn() };
    const service = new AuditLogServiceImpl(
      repo as unknown as AuditLogRepository,
    );

    await expect(service.record(input, tx)).resolves.toBeUndefined();

    expect(repo.insert).toHaveBeenCalledWith(input, tx);
  });
});
