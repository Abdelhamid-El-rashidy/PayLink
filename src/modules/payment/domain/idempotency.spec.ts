import { createHash } from 'node:crypto';
import {
  IDEMPOTENCY_TTL_HOURS,
  IdempotencyDecision,
  IdempotencyRecordView,
  IdempotencyStatus,
  canonicalize,
  computeExpiry,
  decide,
  hashRequest,
} from './idempotency';

const FIXED_NOW = new Date('2026-12-01T10:00:00Z');
const BEFORE_NOW = new Date('2026-12-01T09:59:59.999Z');
const AFTER_NOW = new Date('2026-12-01T10:00:00.001Z');
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function makeRecord(
  overrides: Partial<IdempotencyRecordView> = {},
): IdempotencyRecordView {
  return {
    requestHash: HASH_A,
    status: 'COMPLETED',
    expiresAt: new Date(AFTER_NOW.getTime()),
    paymentId: 'pay-123',
    ...overrides,
  };
}

describe('idempotency domain', () => {
  describe('canonicalize', () => {
    it.each<[string, unknown, string]>([
      ['string', '352.50', '"352.50"'],
      ['empty string', '', '""'],
      ['integer number', 42, '42'],
      ['decimal number', 3.14, '3.14'],
      ['boolean true', true, 'true'],
      ['boolean false', false, 'false'],
      ['null', null, 'null'],
    ])(
      'serializes primitive %s deterministically',
      (_label, input, expected) => {
        expect(canonicalize(input)).toBe(expected);
      },
    );

    it('sorts object keys without whitespace', () => {
      expect(canonicalize({ b: 1, a: 2, c: 3 })).toBe('{"a":2,"b":1,"c":3}');
    });

    it('sorts keys recursively in nested objects and arrays of objects', () => {
      const input = {
        z: [
          { d: 4, c: 3 },
          { b: true, a: null },
        ],
        a: { y: '352.50', x: 10 },
      };

      expect(canonicalize(input)).toBe(
        '{"a":{"x":10,"y":"352.50"},"z":[{"c":3,"d":4},{"a":null,"b":true}]}',
      );
    });

    it('produces the exact same output for reordered keys', () => {
      const first = {
        idempotencyKey: 'key-1',
        amount: '352.50',
        metadata: { channel: 'MOBILE', retries: 0 },
        items: [
          { billerId: 'elec', fee: '2.50' },
          { billerId: 'water', fee: '1.00' },
        ],
      };
      const second = {
        items: [
          { fee: '2.50', billerId: 'elec' },
          { fee: '1.00', billerId: 'water' },
        ],
        metadata: { retries: 0, channel: 'MOBILE' },
        amount: '352.50',
        idempotencyKey: 'key-1',
      };

      expect(canonicalize(first)).toBe(canonicalize(second));
    });

    it('preserves array order', () => {
      const first = { items: [{ a: 1 }, { b: 2 }] };
      const second = { items: [{ b: 2 }, { a: 1 }] };

      expect(canonicalize(first)).not.toBe(canonicalize(second));
      expect(canonicalize([3, 1, 2])).toBe('[3,1,2]');
    });

    it('does not alter money strings', () => {
      expect(canonicalize({ amount: '352.50' })).toBe('{"amount":"352.50"}');
      expect(canonicalize({ amount: '352.5' })).toBe('{"amount":"352.5"}');
      expect(canonicalize({ amount: '352.50' })).not.toBe(
        canonicalize({ amount: '352.5' }),
      );
    });
  });

  describe('hashRequest', () => {
    it('returns a 64-char lowercase SHA-256 hex digest of canonicalize(body)', () => {
      const body = { b: '352.50', a: 1, nested: { d: false, c: null } };
      const expected = createHash('sha256')
        .update(canonicalize(body))
        .digest('hex');

      const hash = hashRequest(body);

      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(hash).toBe(expected);
    });

    it('returns the same hash when object keys are reordered', () => {
      const bodyA = {
        billerCode: 'ELC',
        amount: '352.50',
        extra: { second: 2, first: 1 },
      };
      const bodyB = {
        extra: { first: 1, second: 2 },
        amount: '352.50',
        billerCode: 'ELC',
      };

      expect(hashRequest(bodyA)).toBe(hashRequest(bodyB));
    });

    it.each<[string, unknown, unknown]>([
      [
        'trailing zero in money string',
        { amount: '352.50' },
        { amount: '352.5' },
      ],
      ['numeric value difference', { count: 1 }, { count: 2 }],
      ['boolean difference', { confirm: true }, { confirm: false }],
      ['array element order', { ids: [1, 2] }, { ids: [2, 1] }],
      ['null vs string', { ref: null }, { ref: 'null' }],
    ])('returns different hashes on %s', (_label, left, right) => {
      expect(hashRequest(left)).not.toBe(hashRequest(right));
    });
  });

  describe('decide', () => {
    it('returns PROCEED when existing record is null', () => {
      const decision: IdempotencyDecision = decide(null, HASH_A, FIXED_NOW);
      expect(decision).toBe('PROCEED');
    });

    it.each<[string, Date, string, IdempotencyStatus, string | null]>([
      [
        'expired before now (COMPLETED, matching hash)',
        BEFORE_NOW,
        HASH_A,
        'COMPLETED',
        'pay-1',
      ],
      [
        'expired before now (IN_PROGRESS, different hash)',
        BEFORE_NOW,
        HASH_B,
        'IN_PROGRESS',
        null,
      ],
      [
        'boundary expiresAt === now (COMPLETED, matching hash)',
        new Date(FIXED_NOW.getTime()),
        HASH_A,
        'COMPLETED',
        'pay-1',
      ],
      [
        'boundary expiresAt === now (IN_PROGRESS, different hash)',
        new Date(FIXED_NOW.getTime()),
        HASH_B,
        'IN_PROGRESS',
        null,
      ],
    ])(
      'returns PROCEED when %s',
      (_label, expiresAt, requestHash, status, paymentId) => {
        const record = makeRecord({
          expiresAt,
          requestHash,
          status,
          paymentId,
        });

        expect(decide(record, HASH_A, FIXED_NOW)).toBe('PROCEED');
      },
    );

    it.each<[IdempotencyStatus, string | null]>([
      ['COMPLETED', 'pay-1'],
      ['IN_PROGRESS', null],
    ])(
      'returns CONFLICT when unexpired hash mismatches and status is %s',
      (status, paymentId) => {
        const record = makeRecord({
          requestHash: HASH_B,
          status,
          paymentId,
          expiresAt: AFTER_NOW,
        });

        expect(decide(record, HASH_A, FIXED_NOW)).toBe('CONFLICT');
      },
    );

    it.each<[IdempotencyStatus, string | null, IdempotencyDecision]>([
      ['COMPLETED', 'pay-1', 'REPLAY'],
      ['IN_PROGRESS', null, 'IN_PROGRESS'],
    ])(
      'returns %s when unexpired hash matches and status is %s',
      (status, paymentId, expected) => {
        const record = makeRecord({
          requestHash: HASH_A,
          status,
          paymentId,
          expiresAt: AFTER_NOW,
        });

        expect(decide(record, HASH_A, FIXED_NOW)).toBe(expected);
      },
    );
  });

  describe('IDEMPOTENCY_TTL_HOURS and computeExpiry', () => {
    it('defines IDEMPOTENCY_TTL_HOURS as 24', () => {
      expect(IDEMPOTENCY_TTL_HOURS).toBe(24);
    });

    it.each<[Date, Date]>([
      [new Date('2026-12-01T10:00:00Z'), new Date('2026-12-02T10:00:00Z')],
      [new Date('2026-12-31T15:30:00Z'), new Date('2027-01-01T15:30:00Z')],
    ])('adds 24 hours to %s without mutating input', (input, expected) => {
      const originalTime = input.getTime();

      const expiry = computeExpiry(input);

      expect(expiry).toBeInstanceOf(Date);
      expect(expiry).not.toBe(input);
      expect(expiry.getTime()).toBe(expected.getTime());
      expect(input.getTime()).toBe(originalTime);
    });
  });
});
