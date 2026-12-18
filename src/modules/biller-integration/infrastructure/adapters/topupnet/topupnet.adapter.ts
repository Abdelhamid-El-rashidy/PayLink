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

interface TopUpNetAccepted {
  status: 'ACCEPTED';
  topupRef?: string;
}

interface TopUpNetRejected {
  status: 'REJECTED';
  errorCode?: string;
  errorMessage?: string;
}

interface TopUpNetStatus {
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  reason?: string;
}

interface TopUpNetSettlementItem {
  reference: string;
  amount: string;
  paidAt: string;
}

const EGYPTIAN_MOBILE = /^01[0125]\d{8}$/;

@Injectable()
export class TopUpNetAdapter implements BillerAdapter {
  readonly code = 'topupnet';
  readonly capabilities: BillerCapabilities;

  constructor(
    private readonly http: BillerHttpClient,
    private readonly settings: BillerIntegrationSettings,
  ) {
    this.capabilities = {
      responseMode: 'ASYNC_CALLBACK',
      supportsLiveInquiry: false,
      pendingDeadlineMs: settings.topUpNetPendingDeadlineMs,
    };
  }

  async inquire(request: InquiryRequest): Promise<InquiryResult> {
    if (!EGYPTIAN_MOBILE.test(request.subscriberRef)) {
      return { found: false, reason: 'INVALID_SUBSCRIBER' };
    }
    if (!request.requestedAmount) {
      return { found: false, reason: 'AMOUNT_REQUIRED' };
    }
    return { found: true, amountDue: request.requestedAmount };
  }

  async pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    const response = await this.http.send({
      method: 'POST',
      url: `${this.base}/v1/topups`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: request.paymentRef,
        msisdn: request.subscriberRef,
        amount: request.amount.toString(),
        callbackUrl: this.settings.topUpNetCallbackUrl,
      }),
    });
    const reply = parseJsonBody<TopUpNetAccepted | TopUpNetRejected>(
      response,
      [202, 422],
    );
    if (reply.status === 'ACCEPTED') return { outcome: 'PENDING' };
    return {
      outcome: 'REFUSED',
      reasonCode: reply.errorCode ?? 'REJECTED',
      reasonMessage: reply.errorMessage ?? 'The mobile top-up was rejected',
    };
  }

  async queryStatus(paymentRef: string): Promise<BillerPaymentResult> {
    const response = await this.http.send({
      method: 'GET',
      url: `${this.base}/v1/topups/${encodeURIComponent(paymentRef)}`,
    });
    if (response.status === 404) {
      return { outcome: 'UNKNOWN', cause: 'NOT_FOUND_AT_BILLER' };
    }
    const reply = parseJsonBody<TopUpNetStatus>(response, [200]);
    if (reply.status === 'SUCCESS') return { outcome: 'CONFIRMED' };
    if (reply.status === 'FAILED') {
      return {
        outcome: 'REFUSED',
        reasonCode: 'TOPUP_FAILED',
        reasonMessage: reply.reason ?? 'The mobile top-up did not go through',
      };
    }
    return { outcome: 'PENDING' };
  }

  async fetchSettlement(date: string): Promise<SettlementRecord[]> {
    const response = await this.http.send({
      method: 'GET',
      url: `${this.base}/v1/settlement?date=${encodeURIComponent(date)}`,
    });
    const items = parseJsonBody<TopUpNetSettlementItem[]>(response, [200]);
    return items.map((item) => ({
      paymentRef: item.reference,
      amount: parseMoney(item.amount),
      paidAt: parseInstant(item.paidAt),
    }));
  }

  private get base(): string {
    return this.settings.topUpNetBaseUrl;
  }
}
