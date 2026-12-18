import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { UnauthenticatedError } from '../../../common/domain/errors';
import { BillerWorkflowSettings } from '../application/biller-workflow.settings';
import { isValidCallbackSignature } from '../domain/callback-signature';

export const TOPUPNET_SIGNATURE_HEADER = 'x-topupnet-signature';

@Injectable()
export class TopUpNetSignatureGuard implements CanActivate {
  constructor(private readonly settings: BillerWorkflowSettings) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { rawBody?: Buffer }>();
    const rawBody = request.rawBody
      ? request.rawBody.toString('utf8')
      : JSON.stringify(request.body ?? {});
    const presented = request.headers[TOPUPNET_SIGNATURE_HEADER];
    const signature = Array.isArray(presented) ? presented[0] : presented;
    if (
      !isValidCallbackSignature(
        this.settings.topUpNetCallbackSecret,
        rawBody,
        signature,
      )
    ) {
      throw new UnauthenticatedError(
        'Invalid callback signature',
        'INVALID_CALLBACK_SIGNATURE',
      );
    }
    return true;
  }
}
