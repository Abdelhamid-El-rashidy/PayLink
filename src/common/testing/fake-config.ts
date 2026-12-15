import { ConfigService } from '@nestjs/config';

/** Minimal ConfigService stand-in for unit tests. */
export function fakeConfig(values: Record<string, unknown>): ConfigService {
  return {
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (!(key in values)) throw new Error(`Missing config ${key}`);
      return values[key];
    },
  } as unknown as ConfigService;
}
