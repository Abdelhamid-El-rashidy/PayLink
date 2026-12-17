import { Injectable } from '@nestjs/common';
import {
  OtpDeliveryInput,
  OtpDeliveryPort,
} from '../application/otp-delivery.port';

/** Placeholder until P4's notification module provides the real SMS delivery. */
@Injectable()
export class NoopOtpDeliveryAdapter extends OtpDeliveryPort {
  async deliver(_input: OtpDeliveryInput): Promise<void> {
    return Promise.resolve();
  }
}
