import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateBillerDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsString()
  protocol: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
