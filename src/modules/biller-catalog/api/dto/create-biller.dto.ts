import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { BillerProtocol } from '../../domain/biller-protocol';

export class CreateBillerDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsIn(Object.values(BillerProtocol))
  protocol: BillerProtocol;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
