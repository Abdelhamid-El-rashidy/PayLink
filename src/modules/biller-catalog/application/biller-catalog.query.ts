import { ActiveBillerView, PayableService } from '../domain/biller.types';

export abstract class BillerCatalogQuery {
  abstract getPayableService(serviceId: string): Promise<PayableService>;
  abstract listActiveBillers(): Promise<ActiveBillerView[]>;
}
