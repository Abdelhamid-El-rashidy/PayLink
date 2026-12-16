import { Injectable } from '@nestjs/common';
import { BadRequestError } from '../../../common/domain/errors';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditLogService } from '../../audit/application/audit-log.service';
import { CreateBillerInput, UpdateBillerInput } from '../domain/biller.types';
import { BillerEntity } from '../infrastructure/biller.entity';

@Injectable()
export class BillerCatalogService {
  constructor(private readonly audit: AuditLogService) {}

  async createBiller(
    input: CreateBillerInput,
    actor: { id: string; role: string },
    tx: Tx,
  ): Promise<BillerEntity> {
    const repo = tx.getRepository(BillerEntity);
    const entity = repo.create({
      name: input.name,
      protocol: input.protocol,
      active: input.active ?? true,
    });
    const saved = await repo.save(entity);
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'BILLER_CREATED',
        entityType: 'Biller',
        entityId: saved.id,
        newValue: {
          id: saved.id,
          name: saved.name,
          protocol: saved.protocol,
          active: saved.active,
        },
      },
      tx,
    );
    return saved;
  }

  async updateBiller(
    id: string,
    input: UpdateBillerInput,
    actor: { id: string; role: string },
    tx: Tx,
  ): Promise<BillerEntity> {
    const repo = tx.getRepository(BillerEntity);
    const found = await repo.findOne({ where: { id } });
    if (!found)
      throw new BadRequestError('Biller not found', 'BILLER_NOT_FOUND');
    const old = {
      id: found.id,
      name: found.name,
      protocol: found.protocol,
      active: found.active,
    };
    if (input.name !== undefined) found.name = input.name;
    if (input.protocol !== undefined) found.protocol = input.protocol;
    if (input.active !== undefined) found.active = input.active;
    const saved = await repo.save(found);
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'BILLER_UPDATED',
        entityType: 'Biller',
        entityId: saved.id,
        oldValue: old,
        newValue: {
          id: saved.id,
          name: saved.name,
          protocol: saved.protocol,
          active: saved.active,
        },
      },
      tx,
    );
    return saved;
  }

  async setBillerActive(
    id: string,
    active: boolean,
    actor: { id: string; role: string },
    tx: Tx,
  ): Promise<void> {
    const repo = tx.getRepository(BillerEntity);
    const found = await repo.findOne({ where: { id } });
    if (!found)
      throw new BadRequestError('Biller not found', 'BILLER_NOT_FOUND');
    const old = found.active;
    found.active = active;
    await repo.save(found);
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'BILLER_ACTIVE_CHANGED',
        entityType: 'Biller',
        entityId: id,
        oldValue: { active: old },
        newValue: { active },
      },
      tx,
    );
  }
}
