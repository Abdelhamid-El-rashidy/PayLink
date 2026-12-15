import { Money } from '../../../common/domain/money';

export type ServiceType = 'ELECTRICITY' | 'WATER' | 'MOBILE_TOPUP' | 'INTERNET';

export interface ServiceField {
  key: string;
  label: string;
  required: boolean;
}

export interface PayableService {
  serviceId: string;
  billerId: string;
  serviceType: ServiceType;
  minAmount: Money;
  maxAmount: Money;
  active: boolean;
  billerActive: boolean;
}

export interface ActiveBillerView {
  billerId: string;
  name: string;
  services: Array<{
    serviceId: string;
    name: string;
    serviceType: ServiceType;
    minAmount: string;
    maxAmount: string;
    fields: ServiceField[];
  }>;
}
