import { Injectable } from '@nestjs/common';
import { BillerIntegrationSettings } from '../../../application/biller-integration.settings';
import {
  BillerAdapter,
  BillerCapabilities,
  BillerPaymentRequest,
  BillerPaymentResult,
  InquiryRequest,
  InquiryResult,
  SettlementRecord,
} from '../../../domain/biller-contracts';
import { BillerProtocolError } from '../../../domain/biller-errors';
import { BillerHttpClient } from '../../http/biller-http.client';
import { asArray, parseInstant, parseMoney } from '../../http/wire-parsing';
import { describeAquaCoFault } from './aquaco.faults';
import { buildEnvelope, parseEnvelope, SoapReply } from './aquaco.soap';

@Injectable()
export class AquaCoAdapter implements BillerAdapter {
  readonly code = 'aquaco';
  readonly capabilities: BillerCapabilities;

  constructor(
    private readonly http: BillerHttpClient,
    private readonly settings: BillerIntegrationSettings,
  ) {
    this.capabilities = {
      responseMode: 'SYNCHRONOUS',
      supportsLiveInquiry: true,
      pendingDeadlineMs: settings.timeoutMs,
    };
  }

  async inquire(request: InquiryRequest): Promise<InquiryResult> {
    const reply = await this.call('GetBill', {
      AccountNo: request.subscriberRef,
    });
    if (reply.fault) {
      const meaning = describeAquaCoFault(reply.fault.code);
      if (meaning.kind === 'NOT_FOUND')
        return { found: false, reason: 'NOT_FOUND' };
      if (meaning.kind === 'INVALID_SUBSCRIBER') {
        return { found: false, reason: 'INVALID_SUBSCRIBER' };
      }
      throw new BillerProtocolError(meaning.message);
    }
    return {
      found: true,
      amountDue: parseMoney(reply.body['BillAmount']),
      customerName: reply.body['CustomerName']
        ? String(reply.body['CustomerName'])
        : undefined,
    };
  }

  async pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    const reply = await this.call('SubmitPayment', {
      PaymentId: request.paymentRef,
      AccountNo: request.subscriberRef,
      Amount: request.amount.toString(),
    });
    if (reply.fault) {
      const meaning = describeAquaCoFault(reply.fault.code);
      if (meaning.kind === 'TECHNICAL')
        throw new BillerProtocolError(meaning.message);
      return {
        outcome: 'REFUSED',
        reasonCode: reply.fault.code,
        reasonMessage: meaning.message,
      };
    }
    return this.toStatusResult(reply);
  }

  async queryStatus(paymentRef: string): Promise<BillerPaymentResult> {
    const reply = await this.call('GetPaymentStatus', {
      PaymentId: paymentRef,
    });
    if (reply.fault) {
      throw new BillerProtocolError(
        describeAquaCoFault(reply.fault.code).message,
      );
    }
    return this.toStatusResult(reply);
  }

  async fetchSettlement(date: string): Promise<SettlementRecord[]> {
    const reply = await this.call('GetSettlement', { Date: date });
    if (reply.fault) {
      throw new BillerProtocolError(
        describeAquaCoFault(reply.fault.code).message,
      );
    }
    const payments = asArray(
      reply.body['Payment'] as
        Record<string, unknown> | Record<string, unknown>[] | undefined,
    );
    return payments.map((payment) => ({
      paymentRef: String(payment['PaymentId']),
      amount: parseMoney(payment['Amount']),
      paidAt: parseInstant(payment['PaidAt']),
    }));
  }

  private async call(
    operation: string,
    fields: Record<string, string>,
  ): Promise<SoapReply> {
    const response = await this.http.send({
      method: 'POST',
      url: `${this.settings.aquaCoBaseUrl}/ws`,
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: operation,
      },
      body: buildEnvelope(operation, fields),
    });
    if (response.status !== 200 && response.status !== 500) {
      throw new BillerProtocolError(
        `Unexpected AquaCo HTTP status ${response.status}`,
      );
    }
    return parseEnvelope(response.body, operation);
  }

  private toStatusResult(reply: SoapReply): BillerPaymentResult {
    const status = String(reply.body['Status'] ?? '');
    if (status === 'PAID') {
      return {
        outcome: 'CONFIRMED',
        billerReference: reply.body['AquaRef']
          ? String(reply.body['AquaRef'])
          : undefined,
      };
    }
    if (status === 'REFUSED') {
      return {
        outcome: 'REFUSED',
        reasonCode: 'REFUSED',
        reasonMessage: 'The water company refused the payment',
      };
    }
    if (status === 'NOT_FOUND') {
      return { outcome: 'UNKNOWN', cause: 'NOT_FOUND_AT_BILLER' };
    }
    throw new BillerProtocolError(
      `Unrecognised AquaCo payment status ${status}`,
    );
  }
}
