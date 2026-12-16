import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumberString,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class ServiceFieldDto {
  @IsString()
  key: string;

  @IsString()
  label: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsString()
  pattern?: string;

  @IsOptional()
  sortOrder?: number;
}

export class CreateServiceDto {
  @IsIn(['ELECTRICITY', 'WATER', 'MOBILE_TOPUP', 'INTERNET'])
  serviceType: 'ELECTRICITY' | 'WATER' | 'MOBILE_TOPUP' | 'INTERNET';

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  subscriberLabel?: string;

  @IsNumberString()
  minAmount: string;

  @IsNumberString()
  maxAmount: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceFieldDto)
  fields?: ServiceFieldDto[];
}
