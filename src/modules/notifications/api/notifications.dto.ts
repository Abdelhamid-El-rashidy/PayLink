import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class NotificationPageQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class NotificationSearchQueryDto {
  @ApiProperty({ example: 'PL-1A2B3C4D5E6F' })
  @IsString()
  paymentRef: string;
}

export class NotificationViewDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ nullable: true })
  paymentRef: string | null;

  @ApiProperty()
  eventType: string;

  @ApiProperty({ enum: ['SMS', 'PUSH', 'EMAIL'] })
  channel: string;

  @ApiProperty()
  subject: string;

  @ApiProperty()
  body: string;

  @ApiProperty({ enum: ['PENDING', 'DELIVERED', 'UNDELIVERED'] })
  state: string;

  @ApiProperty()
  retryCount: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ nullable: true })
  deliveredAt: Date | null;
}

export class NotificationPageDto {
  @ApiProperty({ type: [NotificationViewDto] })
  items: NotificationViewDto[];

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  total: number;
}
