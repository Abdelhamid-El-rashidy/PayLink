import {
  PaymentEventPayload,
  PaymentEventType,
} from '../../../common/events/payment-events';
import { NotificationChannel } from './notification-channel';
import { renderMessage, shouldNotifyFor } from './notification-templates';

const payload: PaymentEventPayload = {
  paymentRef: 'PL-ABC123',
  accountId: 'account-1',
  billerCode: 'electroco',
  billerName: 'ElectroCo',
  subscriberRef: '123456',
  billAmount: '350.00',
  serviceFee: '2.50',
  totalAmount: '352.50',
  state: 'COMPLETED',
};

describe('notification templates', () => {
  it('renders the completion message with biller, amounts and reference', () => {
    const message = renderMessage(
      PaymentEventType.COMPLETED,
      NotificationChannel.SMS,
      payload,
    );
    expect(message?.body).toContain('PL-ABC123');
    expect(message?.body).toContain('ElectroCo');
    expect(message?.body).toContain('350.00');
    expect(message?.body).toContain('2.50');
    expect(message?.body).toContain('352.50');
  });

  it('renders the failure reason and states that funds were released', () => {
    const message = renderMessage(
      PaymentEventType.FAILED,
      NotificationChannel.SMS,
      { ...payload, failureReason: 'The water account is suspended' },
    );
    expect(message?.body).toContain('The water account is suspended');
    expect(message?.body).toContain('released');
  });

  it('renders the processing message for unknown outcomes', () => {
    const message = renderMessage(
      PaymentEventType.UNKNOWN,
      NotificationChannel.PUSH,
      payload,
    );
    expect(message?.body).toContain('still being processed');
  });

  it('returns null for events without a template', () => {
    expect(
      renderMessage(
        PaymentEventType.INITIATED,
        NotificationChannel.SMS,
        payload,
      ),
    ).toBeNull();
  });

  it('notifies for outcomes but only for manual refunds', () => {
    expect(shouldNotifyFor(PaymentEventType.COMPLETED, payload)).toBe(true);
    expect(shouldNotifyFor(PaymentEventType.FAILED, payload)).toBe(true);
    expect(shouldNotifyFor(PaymentEventType.UNKNOWN, payload)).toBe(true);
    expect(shouldNotifyFor(PaymentEventType.INITIATED, payload)).toBe(false);
    expect(
      shouldNotifyFor(PaymentEventType.REFUNDED, {
        ...payload,
        refundKind: 'AUTOMATIC',
      }),
    ).toBe(false);
    expect(
      shouldNotifyFor(PaymentEventType.REFUNDED, {
        ...payload,
        refundKind: 'MANUAL',
      }),
    ).toBe(true);
  });
});
