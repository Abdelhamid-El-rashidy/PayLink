import {
  PaymentEventPayload,
  PaymentEventType,
} from '../../../common/events/payment-events';
import { NotificationChannel } from './notification-channel';

export interface RenderedMessage {
  subject: string;
  body: string;
}

export function shouldNotifyFor(
  eventType: string,
  payload: PaymentEventPayload,
): boolean {
  if (eventType === PaymentEventType.REFUNDED) {
    return payload.refundKind === 'MANUAL';
  }
  return (
    eventType === PaymentEventType.COMPLETED ||
    eventType === PaymentEventType.FAILED ||
    eventType === PaymentEventType.UNKNOWN
  );
}

export function renderMessage(
  eventType: string,
  _channel: NotificationChannel,
  payload: PaymentEventPayload,
): RenderedMessage | null {
  const ref = payload.paymentRef;
  const biller = payload.billerName;
  switch (eventType) {
    case PaymentEventType.COMPLETED:
      return {
        subject: 'Payment completed',
        body: `Payment ${ref} to ${biller} completed. Amount ${payload.billAmount} EGP, fee ${payload.serviceFee} EGP, total ${payload.totalAmount} EGP.`,
      };
    case PaymentEventType.FAILED:
      return {
        subject: 'Payment failed',
        body: `Payment ${ref} to ${biller} failed: ${payload.failureReason ?? 'the biller did not accept it'}. The ${payload.totalAmount} EGP held for it has been released to your wallet.`,
      };
    case PaymentEventType.UNKNOWN:
      return {
        subject: 'Payment is being processed',
        body: `Payment ${ref} to ${biller} is still being processed. Your ${payload.totalAmount} EGP stays reserved and we will notify you of the final outcome.`,
      };
    case PaymentEventType.REFUNDED:
      return {
        subject: 'Refund completed',
        body: `Your refund for payment ${ref} to ${biller} of ${payload.totalAmount} EGP has been credited to your wallet.`,
      };
    default:
      return null;
  }
}
