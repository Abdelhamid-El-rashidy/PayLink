import { Money } from '../../../common/domain/money';

export type ServiceType = 'ELECTRICITY' | 'WATER' | 'MOBILE_TOPUP' | 'INTERNET';

export interface ServiceField {
  key: string;
  label: string;
  type?: string;
  required: boolean;
  pattern?: string;
  sortOrder?: number;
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

export interface CreateBillerInput {
  name: string;
  protocol: string;
  active?: boolean;
}

export interface UpdateBillerInput {
  name?: string;
  protocol?: string;
  active?: boolean;
}

export interface CreateServiceInput {
  serviceType: ServiceType;
  name: string;
  subscriberLabel?: string;
  minAmount: string;
  maxAmount: string;
  active?: boolean;
  fields?: ServiceField[];
}

export interface UpdateServiceInput {
  serviceType?: ServiceType;
  name?: string;
  subscriberLabel?: string;
  minAmount?: string;
  maxAmount?: string;
  active?: boolean;
  fields?: ServiceField[];
}
