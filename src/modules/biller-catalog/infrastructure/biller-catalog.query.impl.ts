import { Injectable } from '@nestjs/common';
import {
  BillerInactiveError,
  ServiceInactiveError,
  ServiceNotFoundError,
} from '../../../common/domain/errors';
import { BillerCatalogQuery } from '../application/biller-catalog.query';
import {
  ActiveBillerView,
  PayableService,
  ServiceType,
} from '../domain/biller.types';
import { BillerRepository } from './biller.repository';
import { BillerServiceRepository } from './biller-service.repository';

@Injectable()
export class BillerCatalogQueryImpl extends BillerCatalogQuery {
  constructor(
    private readonly billers: BillerRepository,
    private readonly services: BillerServiceRepository,
  ) {
    super();
  }

  async getPayableService(serviceId: string): Promise<PayableService> {
    const svc = await this.services.findByIdWithBiller(serviceId);
    if (!svc) {
      throw new ServiceNotFoundError(serviceId);
    }
    if (!svc.biller?.active) {
      throw new BillerInactiveError(svc.billerId);
    }
    if (!svc.active) {
      throw new ServiceInactiveError(serviceId);
    }
    return {
      serviceId: svc.id,
      billerId: svc.billerId,
      serviceType: svc.serviceType as ServiceType,
      minAmount: svc.minAmount,
      maxAmount: svc.maxAmount,
      active: svc.active,
      billerActive: svc.biller.active,
    };
  }

  async listActiveBillers(): Promise<ActiveBillerView[]> {
    const all = await this.billers.findAllActive();
    return all.map((b) => ({
      billerId: b.id,
      name: b.name,
      services: (b.services || [])
        .filter((s) => s.active)
        .map((s) => ({
          serviceId: s.id,
          name: s.name,
          serviceType: s.serviceType as ServiceType,
          minAmount: s.minAmount.toString(),
          maxAmount: s.maxAmount.toString(),
          fields: (s.fields || [])
            .sort((a, b2) => a.sortOrder - b2.sortOrder)
            .map((f) => ({
              key: f.key,
              label: f.label,
              type: f.fieldType,
              required: f.required,
              pattern: f.pattern ?? undefined,
              sortOrder: f.sortOrder,
            })),
        })),
    }));
  }
}
