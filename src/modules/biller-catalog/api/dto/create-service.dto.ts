import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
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
  @IsInt()
  @Min(0)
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

  @Matches(/^\d+(\.\d{1,2})?$/)
  minAmount: string;

  @Matches(/^\d+(\.\d{1,2})?$/)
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
