import { ServiceType } from '../../../fees-commissions';

export type BillerServiceInfo = {
  billerId: string;
  serviceType: ServiceType;
  active: boolean;
};

export abstract class BillerCatalogPort {
  abstract getService(serviceId: string): Promise<BillerServiceInfo | null>;
}
