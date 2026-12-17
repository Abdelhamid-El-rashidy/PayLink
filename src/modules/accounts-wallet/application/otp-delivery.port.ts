export interface OtpDeliveryInput {
  accountId: string;
  phone: string;
  code: string;
  expiresAt: Date;
}

/** Hand-off to the notification module (T16). The code must never be logged by an adapter. */
export abstract class OtpDeliveryPort {
  abstract deliver(input: OtpDeliveryInput): Promise<void>;
}
