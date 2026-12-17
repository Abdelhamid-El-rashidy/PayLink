import { IsIn, IsObject, IsOptional, IsUUID } from 'class-validator';
import { ServiceType } from '../../application/fee-policy.port';

export const SERVICE_TYPES: readonly ServiceType[] = [
  'ELECTRICITY',
  'WATER',
  'MOBILE_TOPUP',
  'INTERNET',
];

export class UpdateFeeRuleDto {
  @IsIn(SERVICE_TYPES)
  serviceType: ServiceType;

  @IsOptional()
  @IsUUID()
  billerId?: string;

  @IsObject()
  rule: Record<string, unknown>;
}
