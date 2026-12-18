import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { BillerCatalogQuery } from '../../biller-catalog';
import { BillerGateway } from '../../biller-integration';
import { BillerTimeoutError } from '../../biller-integration/domain/biller-errors';
import {
  BillerGatewayPort,
  BillerPayResult,
  BillerQueryResult,
  BillInquiryResult,
} from '../application/ports/biller-gateway.port';

@Injectable()
export class PaymentBillerGatewayAdapter extends BillerGatewayPort {
  constructor(
    private readonly gateway: BillerGateway,
    private readonly catalog: BillerCatalogQuery,
  ) {
    super();
  }

  async inquire(
    billerId: string,
    subscriberRef: string,
    requestedAmount?: Money,
  ): Promise<BillInquiryResult> {
    const code = await this.codeOf(billerId);
    const result = await this.gateway.inquire(code, {
      subscriberRef,
      requestedAmount,
    });
    if (result.found === false) {
      throw new NotFoundError('Bill not found', 'BILL_NOT_FOUND', {
        reason: result.reason,
      });
    }
    return { billerReference: subscriberRef, amountDue: result.amountDue };
  }

  async pay(
    billerId: string,
    paymentRef: string,
    subscriberRef: string,
    amount: BillInquiryResult['amountDue'],
  ): Promise<BillerPayResult> {
    const result = await this.gateway.pay(await this.codeOf(billerId), {
      paymentRef,
      subscriberRef,
      amount,
    });
    if (result.outcome === 'CONFIRMED') return { outcome: 'CONFIRMED' };
    if (result.outcome === 'REFUSED') {
      return { outcome: 'REFUSED', reason: result.reasonMessage };
    }
    if (result.outcome === 'PENDING') return { outcome: 'ACCEPTED_PENDING' };
    throw new BillerTimeoutError(
      `Payment ${paymentRef} has an unknown outcome`,
    );
  }

  async queryPayment(
    billerId: string,
    paymentRef: string,
  ): Promise<BillerQueryResult> {
    const result = await this.gateway.queryStatus(
      await this.codeOf(billerId),
      paymentRef,
    );
    if (result.outcome === 'CONFIRMED') return { outcome: 'CONFIRMED' };
    if (result.outcome === 'REFUSED') {
      return { outcome: 'REFUSED', reason: result.reasonMessage };
    }
    if (result.outcome === 'PENDING') return { outcome: 'PENDING' };
    return { outcome: 'NOT_FOUND' };
  }

  private async codeOf(billerId: string): Promise<string> {
    const billers = await this.catalog.listActiveBillers();
    const biller = billers.find((item) => item.billerId === billerId);
    if (!biller)
      throw new NotFoundError(
        'Biller is not available',
        'BILLER_NOT_AVAILABLE',
      );
    const code = biller.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!this.gateway.isAvailable(code)) {
      throw new NotFoundError(
        'Biller integration is not available',
        'BILLER_NOT_AVAILABLE',
      );
    }
    return code;
  }
}
