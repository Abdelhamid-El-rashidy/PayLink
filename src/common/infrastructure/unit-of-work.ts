import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

/** A database transaction handle. Required (never optional) parameter of every wallet/ledger/audit write. */
export type Tx = EntityManager;

/**
 * Opens THE transaction for a use case. Orchestrators (e.g. pay-bill) call `run` once and pass the
 * `Tx` into every service they call, so payment + wallet + ledger + audit + outbox commit atomically.
 */
@Injectable()
export class UnitOfWork {
  constructor(private readonly dataSource: DataSource) {}

  run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.dataSource.transaction('READ COMMITTED', work);
  }
}
