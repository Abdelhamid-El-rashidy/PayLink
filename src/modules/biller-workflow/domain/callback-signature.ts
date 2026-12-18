import { createHmac, timingSafeEqual } from 'node:crypto';

export function signCallback(secret: string, rawBody: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function isValidCallbackSignature(
  secret: string,
  rawBody: string,
  presented: string | undefined,
): boolean {
  if (!presented) return false;
  const expected = Buffer.from(signCallback(secret, rawBody), 'utf8');
  const actual = Buffer.from(presented, 'utf8');
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}
