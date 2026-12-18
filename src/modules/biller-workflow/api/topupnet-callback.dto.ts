import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TopUpNetCallbackDto {
  @ApiProperty({ example: 'PL-1A2B3C4D5E6F' })
  @IsString()
  @IsNotEmpty()
  reference: string;

  @ApiProperty({ enum: ['success', 'failed'] })
  @IsIn(['success', 'failed'])
  status: 'success' | 'failed';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class TopUpNetCallbackResponseDto {
  @ApiProperty()
  received: boolean;

  @ApiProperty({ enum: ['APPLIED', 'DUPLICATE', 'UNKNOWN_REFERENCE'] })
  resolution: string;
}
