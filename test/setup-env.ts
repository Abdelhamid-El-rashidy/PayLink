import { readFileSync } from 'fs';
import { parse } from 'dotenv';

function localEnv(): Record<string, string> {
  try {
    return parse(readFileSync('.env'));
  } catch {
    return {};
  }
}

const local = localEnv();

process.env.NODE_ENV = 'test';
process.env.DB_HOST ??= 'localhost';
process.env.DB_PORT ??= local.DB_PORT ?? '5432';
process.env.DB_USER ??= local.DB_USER ?? 'paylink';
process.env.DB_PASSWORD ??= local.DB_PASSWORD ?? 'paylink';
process.env.DB_NAME ??= local.DB_NAME ?? 'paylink_test';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-1234';
