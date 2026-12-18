import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  PaymentOutcomePort,
  PaymentQueryPort,
} from '../../../common/ports/payment.ports';
import { BillerCallbackEntity } from '../infrastructure/biller-callback.entity';

export interface TopUpNetCallbackInput {
  reference: string;
  status: 'success' | 'failed';
  reason?: string;
}

export type CallbackResolution = 'APPLIED' | 'DUPLICATE' | 'UNKNOWN_REFERENCE';

const BILLER_CODE = 'topupnet';

@Injectable()
export class TopUpNetCallbackService {
  private readonly logger = new Logger(TopUpNetCallbackService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly payments: PaymentQueryPort,
    private readonly outcome: PaymentOutcomePort,
  ) {}

  async handle(input: TopUpNetCallbackInput): Promise<CallbackResolution> {
    const resolution = await this.resolve(input);
    await this.dataSource.getRepository(BillerCallbackEntity).insert({
      billerCode: BILLER_CODE,
      externalRef: input.reference,
      result: input.status,
      rawPayload: input,
      isDuplicate: resolution === 'DUPLICATE',
      resolution,
    });
    return resolution;
  }

  private async resolve(
    input: TopUpNetCallbackInput,
  ): Promise<CallbackResolution> {
    const payment = await this.payments.findByRef(input.reference);
    if (!payment) {
      this.logger.warn(
        `Callback for unknown payment reference ${input.reference}`,
      );
      return 'UNKNOWN_REFERENCE';
    }
    const result =
      input.status === 'success'
        ? await this.outcome.complete(input.reference, 'CALLBACK')
        : await this.outcome.fail(
            input.reference,
            {
              code: 'TOPUP_FAILED',
              message: input.reason ?? 'The mobile top-up was not completed',
            },
            'CALLBACK',
          );
    if (!result.applied) {
      this.logger.log(
        `Duplicate ${input.status} callback ignored for ${input.reference}`,
      );
      return 'DUPLICATE';
    }
    return 'APPLIED';
  }
}
