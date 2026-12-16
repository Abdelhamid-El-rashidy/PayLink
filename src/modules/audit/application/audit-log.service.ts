import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditRecordInput } from '../domain/audit-record.types';

export abstract class AuditLogService {
  abstract record(input: AuditRecordInput, tx: Tx): Promise<void>;
}
