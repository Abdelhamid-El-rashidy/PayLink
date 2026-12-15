import { join, sep } from 'path';
import { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';

export interface DbSettings {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

// globs must use forward slashes, also on Windows
const glob = (...parts: string[]) =>
  join(...parts)
    .split(sep)
    .join('/');
// running under ts-node/ts-jest -> .ts files; compiled output -> .js (avoids picking up .d.ts files)
const ext = __filename.endsWith('.ts') ? 'ts' : 'js';

/** Single source of truth for the Nest app, the migration CLI and the tests. */
export function buildTypeOrmOptions(db: DbSettings): DataSourceOptions {
  return {
    type: 'postgres',
    ...db,
    entities: [glob(__dirname, '..', '**', `*.entity.${ext}`)],
    migrations: [glob(__dirname, 'migrations', `*.${ext}`)],
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false, // schema changes only through migrations stored in the repo
    logging: ['error', 'warn'],
  };
}
