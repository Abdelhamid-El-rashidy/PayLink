import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

export interface LeaseClaimOptions {
  alias: string;
  where: string;
  params: ObjectLiteral;
  orderBy: string;
  limit: number;
  now: Date;
  leaseUntil: Date;
}

export async function claimWithLease<T extends ObjectLiteral>(
  dataSource: DataSource,
  target: EntityTarget<T>,
  options: LeaseClaimOptions,
): Promise<T[]> {
  return dataSource.transaction(async (manager) => {
    const repository = manager.getRepository(target);
    const alias = options.alias;
    const rows = await repository
      .createQueryBuilder(alias)
      .where(
        `(${options.where}) AND (${alias}.lockedUntil IS NULL OR ${alias}.lockedUntil < :leaseNow)`,
        { ...options.params, leaseNow: options.now },
      )
      .orderBy(options.orderBy, 'ASC')
      .limit(options.limit)
      .setLock('pessimistic_write')
      .setOnLocked('skip_locked')
      .getMany();
    if (rows.length === 0) return [];
    const ids = rows.map((row) => repository.getId(row));
    await repository
      .createQueryBuilder()
      .update()
      .set({
        lockedUntil: options.leaseUntil,
      } as unknown as QueryDeepPartialEntity<T>)
      .whereInIds(ids)
      .execute();
    return rows;
  });
}
