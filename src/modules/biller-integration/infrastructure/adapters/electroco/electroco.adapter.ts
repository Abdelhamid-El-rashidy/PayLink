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
import { BillerHttpClient } from '../../http/biller-http.client';
import {
  parseInstant,
  parseJsonBody,
  parseMoney,
} from '../../http/wire-parsing';

interface ElectroCoBill {
  amountDue: string;
  customerName?: string;
}

interface ElectroCoPayment {
  status: 'PAID' | 'REFUSED';
  electroRef?: string;
  errorCode?: string;
  errorMessage?: string;
}

interface ElectroCoSettlementItem {
  reference: string;
  amount: string;
  paidAt: string;
}

@Injectable()
export class ElectroCoAdapter implements BillerAdapter {
  readonly code = 'electroco';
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
    const meter = encodeURIComponent(request.subscriberRef);
    const response = await this.http.send({
      method: 'GET',
      url: `${this.base}/v1/bills?meterNumber=${meter}`,
    });
    if (response.status === 404) return { found: false, reason: 'NOT_FOUND' };
    const bill = parseJsonBody<ElectroCoBill>(response, [200]);
    return {
      found: true,
      amountDue: parseMoney(bill.amountDue),
      customerName: bill.customerName,
    };
  }

  async pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    const response = await this.http.send({
      method: 'POST',
      url: `${this.base}/v1/payments`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: request.paymentRef,
        meterNumber: request.subscriberRef,
        amount: request.amount.toString(),
      }),
    });
    return this.toPaymentResult(
      parseJsonBody<ElectroCoPayment>(response, [200, 422]),
    );
  }

  async queryStatus(paymentRef: string): Promise<BillerPaymentResult> {
    const response = await this.http.send({
      method: 'GET',
      url: `${this.base}/v1/payments/${encodeURIComponent(paymentRef)}`,
    });
    if (response.status === 404) {
      return { outcome: 'UNKNOWN', cause: 'NOT_FOUND_AT_BILLER' };
    }
    return this.toPaymentResult(
      parseJsonBody<ElectroCoPayment>(response, [200]),
    );
  }

  async fetchSettlement(date: string): Promise<SettlementRecord[]> {
    const response = await this.http.send({
      method: 'GET',
      url: `${this.base}/v1/settlement?date=${encodeURIComponent(date)}`,
    });
    const items = parseJsonBody<ElectroCoSettlementItem[]>(response, [200]);
    return items.map((item) => ({
      paymentRef: item.reference,
      amount: parseMoney(item.amount),
      paidAt: parseInstant(item.paidAt),
    }));
  }

  private get base(): string {
    return this.settings.electroCoBaseUrl;
  }

  private toPaymentResult(payment: ElectroCoPayment): BillerPaymentResult {
    if (payment.status === 'PAID') {
      return { outcome: 'CONFIRMED', billerReference: payment.electroRef };
    }
    return {
      outcome: 'REFUSED',
      reasonCode: payment.errorCode ?? 'REFUSED',
      reasonMessage:
        payment.errorMessage ?? 'The electricity company refused the payment',
    };
  }
}
