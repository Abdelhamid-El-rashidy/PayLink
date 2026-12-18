import { ConfigService } from '@nestjs/config';

export function readNumber(
  config: ConfigService,
  key: string,
  fallback: number,
): number {
  const raw = config.get<string | number | undefined>(key);
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function readString(
  config: ConfigService,
  key: string,
  fallback: string,
): string {
  const raw = config.get<string | undefined>(key);
  return raw === undefined || raw === '' ? fallback : raw;
}

export function readList(
  config: ConfigService,
  key: string,
  fallback: string[],
): string[] {
  const raw = config.get<string | undefined>(key);
  if (raw === undefined) return fallback;
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function readNumberList(
  config: ConfigService,
  key: string,
  fallback: number[],
): number[] {
  const raw = config.get<string | undefined>(key);
  if (raw === undefined || raw === '') return fallback;
  const parsed = raw
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item));
  return parsed.length > 0 ? parsed : fallback;
}

export function readBoolean(
  config: ConfigService,
  key: string,
  fallback: boolean,
): boolean {
  const raw = config.get<string | boolean | undefined>(key);
  if (raw === undefined || raw === '') return fallback;
  return raw === true || raw === 'true' || raw === '1';
}
