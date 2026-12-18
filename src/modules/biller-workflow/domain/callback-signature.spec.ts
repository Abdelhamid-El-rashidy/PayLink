import { isValidCallbackSignature, signCallback } from './callback-signature';

describe('callback signature', () => {
  const secret = 'shared-secret';
  const body = '{"reference":"PL-1","status":"success"}';

  it('accepts a signature made with the same secret and body', () => {
    expect(
      isValidCallbackSignature(secret, body, signCallback(secret, body)),
    ).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    expect(
      isValidCallbackSignature(secret, body, signCallback('other', body)),
    ).toBe(false);
  });

  it('rejects a tampered body', () => {
    const signature = signCallback(secret, body);
    expect(
      isValidCallbackSignature(
        secret,
        body.replace('success', 'failed'),
        signature,
      ),
    ).toBe(false);
  });

  it('rejects a missing or malformed signature', () => {
    expect(isValidCallbackSignature(secret, body, undefined)).toBe(false);
    expect(isValidCallbackSignature(secret, body, 'abc')).toBe(false);
  });
});
