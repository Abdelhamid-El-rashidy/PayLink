export const PaymentEventType = {
  INITIATED: 'payment.initiated',
  COMPLETED: 'payment.completed',
  FAILED: 'payment.failed',
  UNKNOWN: 'payment.unknown',
  REFUNDED: 'payment.refunded',
} as const;

export type PaymentEventTypeName =
  (typeof PaymentEventType)[keyof typeof PaymentEventType];

export interface PaymentEventPayload {
  paymentRef: string;
  accountId: string;
  agentId?: string;
  billerCode: string;
  billerName: string;
  subscriberRef: string;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  state: string;
  failureReason?: string;
  refundKind?: 'AUTOMATIC' | 'MANUAL';
}

export interface DomainEvent<T = unknown> {
  id: string;
  type: string;
  aggregateRef: string;
  payload: T;
  createdAt: Date;
}
