import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditRecordInput } from '../domain/audit-record.types';
import { AuditLogEntity } from './audit-log.entity';

@Injectable()
export class AuditLogRepository {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly repo: Repository<AuditLogEntity>,
  ) {}

  async insert(input: AuditRecordInput, tx: Tx): Promise<void> {
    const em = tx as EntityManager;
    const repo = em.getRepository(AuditLogEntity);
    await repo.save(
      repo.create({
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        oldValue: (input.oldValue as object) ?? null,
        newValue: (input.newValue as object) ?? null,
        reason: input.reason ?? null,
        referenceId: input.referenceId ?? null,
      }),
    );
  }
}
