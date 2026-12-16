import { Injectable } from '@nestjs/common';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditLogService } from '../application/audit-log.service';
import { AuditRecordInput } from '../domain/audit-record.types';
import { AuditLogRepository } from './audit-log.repository';

@Injectable()
export class AuditLogServiceImpl extends AuditLogService {
  constructor(private readonly repo: AuditLogRepository) {
    super();
  }

  async record(input: AuditRecordInput, tx: Tx): Promise<void> {
    await this.repo.insert(input, tx);
  }
}
