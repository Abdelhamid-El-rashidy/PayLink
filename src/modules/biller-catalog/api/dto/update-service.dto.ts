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

export class UpdateServiceDto {
  @IsOptional()
  @IsIn(['ELECTRICITY', 'WATER', 'MOBILE_TOPUP', 'INTERNET'])
  serviceType?: 'ELECTRICITY' | 'WATER' | 'MOBILE_TOPUP' | 'INTERNET';

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  subscriberLabel?: string;

  @IsOptional()
  @IsNumberString()
  minAmount?: string;

  @IsOptional()
  @IsNumberString()
  maxAmount?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceFieldDto)
  fields?: ServiceFieldDto[];
}
