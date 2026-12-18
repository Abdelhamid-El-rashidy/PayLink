import { BusinessRuleError } from '../../../common/domain/errors';

export class BillerTechnicalError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BillerTimeoutError extends BillerTechnicalError {
  constructor(message: string) {
    super('BILLER_TIMEOUT', message);
  }
}

export class BillerUnavailableError extends BillerTechnicalError {
  constructor(message: string) {
    super('BILLER_UNAVAILABLE', message);
  }
}

export class BillerProtocolError extends BillerTechnicalError {
  constructor(message: string) {
    super('BILLER_PROTOCOL_ERROR', message);
  }
}

export class BillerBusyError extends BillerTechnicalError {
  constructor(billerCode: string) {
    super('BILLER_BUSY', `Too many in-flight calls to ${billerCode}`);
  }
}

export class UnsupportedBillerError extends BusinessRuleError {
  constructor(billerCode: string) {
    super(
      'BILLER_UNSUPPORTED',
      `No integration is available for biller ${billerCode}`,
    );
  }
}
