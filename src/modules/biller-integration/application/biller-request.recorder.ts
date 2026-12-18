import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BillerRequestEntity } from '../infrastructure/biller-request.entity';

export interface BillerRequestRecord {
  paymentRef?: string;
  billerCode: string;
  requestType: 'INQUIRY' | 'PAY' | 'STATUS' | 'SETTLEMENT';
  outcome: string;
  durationMs: number;
  error?: string;
}

@Injectable()
export class BillerRequestRecorder {
  private readonly logger = new Logger(BillerRequestRecorder.name);

  constructor(private readonly dataSource: DataSource) {}

  async record(entry: BillerRequestRecord): Promise<void> {
    try {
      const repository = this.dataSource.getRepository(BillerRequestEntity);
      await repository.insert({
        paymentRef: entry.paymentRef ?? null,
        billerCode: entry.billerCode,
        requestType: entry.requestType,
        outcome: entry.outcome,
        durationMs: entry.durationMs,
        error: entry.error ?? null,
      });
    } catch (error) {
      this.logger.warn(
        `Could not record biller request: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
