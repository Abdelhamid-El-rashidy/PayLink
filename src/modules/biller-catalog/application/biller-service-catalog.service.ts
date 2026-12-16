import { Injectable } from '@nestjs/common';
import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditLogService } from '../../audit/application/audit-log.service';
import { CreateServiceInput, UpdateServiceInput } from '../domain/biller.types';
import { BillerEntity } from '../infrastructure/biller.entity';
import { BillerServiceEntity } from '../infrastructure/biller-service.entity';
import { BillerServiceFieldEntity } from '../infrastructure/biller-service-field.entity';

@Injectable()
export class BillerServiceCatalogService {
  constructor(private readonly audit: AuditLogService) {}

  async createService(
    billerId: string,
    input: CreateServiceInput,
    actor: { id: string; role: string },
    tx: Tx,
  ) {
    const billerRepo = tx.getRepository(BillerEntity);
    const biller = await billerRepo.findOne({ where: { id: billerId } });
    if (!biller)
      throw new BadRequestError('Biller not found', 'BILLER_NOT_FOUND');

    const min = Money.of(input.minAmount);
    const max = Money.of(input.maxAmount);
    if (min.gt(max)) {
      throw new BadRequestError(
        'minAmount must be <= maxAmount',
        'INVALID_SERVICE_AMOUNT_RANGE',
      );
    }

    const svcRepo = tx.getRepository(BillerServiceEntity);
    const svc = svcRepo.create({
      billerId,
      serviceType: input.serviceType,
      name: input.name,
      subscriberLabel: input.subscriberLabel ?? null,
      minAmount: min,
      maxAmount: max,
      active: input.active ?? true,
    });
    const saved = await svcRepo.save(svc);

    if (input.fields?.length) {
      const fRepo = tx.getRepository(BillerServiceFieldEntity);
      const fields = input.fields.map((f, idx) =>
        fRepo.create({
          serviceId: saved.id,
          key: f.key,
          label: f.label,
          fieldType: f.type ?? 'text',
          required: f.required ?? true,
          pattern: f.pattern ?? null,
          sortOrder: f.sortOrder ?? idx,
        }),
      );
      await fRepo.save(fields);
    }

    const withFields = await svcRepo.findOne({
      where: { id: saved.id },
      relations: ['fields'],
    });
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'BILLER_SERVICE_CREATED',
        entityType: 'BillerService',
        entityId: saved.id,
        newValue: withFields,
      },
      tx,
    );
    return withFields ?? saved;
  }

  async updateService(
    serviceId: string,
    input: UpdateServiceInput,
    actor: { id: string; role: string },
    tx: Tx,
  ) {
    const svcRepo = tx.getRepository(BillerServiceEntity);
    const found = await svcRepo.findOne({
      where: { id: serviceId },
      relations: ['fields'],
    });
    if (!found)
      throw new BadRequestError('Service not found', 'SERVICE_NOT_FOUND');
    const old = { ...found, fields: found.fields };

    if (input.serviceType !== undefined) found.serviceType = input.serviceType;
    if (input.name !== undefined) found.name = input.name;
    if (input.subscriberLabel !== undefined)
      found.subscriberLabel = input.subscriberLabel;
    if (input.minAmount !== undefined)
      found.minAmount = Money.of(input.minAmount);
    if (input.maxAmount !== undefined)
      found.maxAmount = Money.of(input.maxAmount);
    if (found.minAmount.gt(found.maxAmount)) {
      throw new BadRequestError(
        'minAmount must be <= maxAmount',
        'INVALID_SERVICE_AMOUNT_RANGE',
      );
    }
    if (input.active !== undefined) found.active = input.active;

    const saved = await svcRepo.save(found);

    if (input.fields) {
      const fRepo = tx.getRepository(BillerServiceFieldEntity);
      await fRepo.delete({ serviceId: saved.id });
      if (input.fields.length) {
        const fields = input.fields.map((f, idx) =>
          fRepo.create({
            serviceId: saved.id,
            key: f.key,
            label: f.label,
            fieldType: f.type ?? 'text',
            required: f.required ?? true,
            pattern: f.pattern ?? null,
            sortOrder: f.sortOrder ?? idx,
          }),
        );
        await fRepo.save(fields);
      }
    }

    const withFields = await svcRepo.findOne({
      where: { id: saved.id },
      relations: ['fields'],
    });
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'BILLER_SERVICE_UPDATED',
        entityType: 'BillerService',
        entityId: saved.id,
        oldValue: old,
        newValue: withFields,
      },
      tx,
    );
    return withFields ?? saved;
  }

  async setServiceActive(
    serviceId: string,
    active: boolean,
    actor: { id: string; role: string },
    tx: Tx,
  ) {
    const svcRepo = tx.getRepository(BillerServiceEntity);
    const found = await svcRepo.findOne({ where: { id: serviceId } });
    if (!found)
      throw new BadRequestError('Service not found', 'SERVICE_NOT_FOUND');
    const old = found.active;
    found.active = active;
    await svcRepo.save(found);
    await this.audit.record(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'BILLER_SERVICE_ACTIVE_CHANGED',
        entityType: 'BillerService',
        entityId: serviceId,
        oldValue: { active: old },
        newValue: { active },
      },
      tx,
    );
  }
}
