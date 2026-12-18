import { Injectable } from '@nestjs/common';
import { Money } from '../../../../common/domain/money';
import {
  BillInquiryResult,
  BillerGatewayPort,
  BillerPayResult,
  BillerQueryResult,
} from '../../application/ports/biller-gateway.port';
import { NotImplementedError } from '../../domain/payment.errors';

// TODO: replaced by P4 implementation
@Injectable()
export class NotImplementedBillerGateway extends BillerGatewayPort {
  async inquire(
    _billerId: string,
    _subscriberRef: string,
  ): Promise<BillInquiryResult> {
    throw new NotImplementedError(
      'BillerGatewayPort.inquire is not implemented',
    );
  }

  async pay(
    _billerId: string,
    _paymentRef: string,
    _subscriberRef: string,
    _amount: Money,
  ): Promise<BillerPayResult> {
    throw new NotImplementedError('BillerGatewayPort.pay is not implemented');
  }

  async queryPayment(
    _billerId: string,
    _paymentRef: string,
  ): Promise<BillerQueryResult> {
    throw new NotImplementedError(
      'BillerGatewayPort.queryPayment is not implemented',
    );
  }
}
