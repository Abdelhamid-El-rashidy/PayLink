import {
  normalizeSupportReference,
  requireSupportReason,
  SUPPORT_REASON_MAX_LENGTH,
  SUPPORT_REFERENCE_MAX_LENGTH,
} from './support-action';

describe('support account actions', () => {
  it('trims a non-blank reason', () => {
    expect(requireSupportReason('  suspected fraud  ')).toBe(
      'suspected fraud',
    );
  });

  it('rejects an empty or whitespace-only reason', () => {
    for (const reason of ['', '   ', '\n\t']) {
      expect(() => requireSupportReason(reason)).toThrow(
        expect.objectContaining({ code: 'INVALID_SUPPORT_REASON' }),
      );
    }
  });

  it(`rejects a reason longer than ${SUPPORT_REASON_MAX_LENGTH} characters`, () => {
    expect(() =>
      requireSupportReason('a'.repeat(SUPPORT_REASON_MAX_LENGTH + 1)),
    ).toThrow(
      expect.objectContaining({ code: 'INVALID_SUPPORT_REASON' }),
    );
  });

  it('treats an absent reference as absent and trims a supplied one', () => {
    expect(normalizeSupportReference(undefined)).toBeUndefined();
    expect(normalizeSupportReference('  TICKET-12  ')).toBe('TICKET-12');
  });

  it('rejects a blank or too-long reference', () => {
    expect(() => normalizeSupportReference('   ')).toThrow(
      expect.objectContaining({ code: 'INVALID_SUPPORT_REFERENCE' }),
    );
    expect(() =>
      normalizeSupportReference('a'.repeat(SUPPORT_REFERENCE_MAX_LENGTH + 1)),
    ).toThrow(
      expect.objectContaining({ code: 'INVALID_SUPPORT_REFERENCE' }),
    );
  });
});
