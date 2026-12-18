import { Inject, Injectable } from '@nestjs/common';
import { BillerAdapter } from '../domain/biller-contracts';
import { UnsupportedBillerError } from '../domain/biller-errors';

export const BILLER_ADAPTERS = Symbol('BILLER_ADAPTERS');

@Injectable()
export class BillerAdapterRegistry {
  private readonly adapters = new Map<string, BillerAdapter>();

  constructor(@Inject(BILLER_ADAPTERS) adapters: BillerAdapter[]) {
    for (const adapter of adapters) {
      if (this.adapters.has(adapter.code)) {
        throw new Error(`Duplicate biller adapter code ${adapter.code}`);
      }
      this.adapters.set(adapter.code, adapter);
    }
  }

  has(code: string): boolean {
    return this.adapters.has(code);
  }

  get(code: string): BillerAdapter {
    const adapter = this.adapters.get(code);
    if (!adapter) throw new UnsupportedBillerError(code);
    return adapter;
  }

  codes(): string[] {
    return [...this.adapters.keys()];
  }
}
