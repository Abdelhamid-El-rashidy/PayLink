import { validateEnv } from './env.validation';

const valid = {
  DB_HOST: 'localhost',
  DB_USER: 'paylink',
  DB_PASSWORD: 'secret',
  DB_NAME: 'paylink',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('applies defaults and converts types', () => {
    const env = validateEnv({ ...valid, PORT: '4000' });
    expect(env.PORT).toBe(4000);
    expect(env.DB_PORT).toBe(5432);
    expect(env.JWT_EXPIRES_IN_SECONDS).toBe(3600);
    expect(env.BCRYPT_COST).toBe(12);
    expect(env.DAILY_LIMIT_BASIC).toBe('5000');
    expect(env.DB_RUN_MIGRATIONS).toBe(true);
  });

  it('parses the string "false" as false (not truthy)', () => {
    expect(
      validateEnv({ ...valid, DB_RUN_MIGRATIONS: 'false' }).DB_RUN_MIGRATIONS,
    ).toBe(false);
  });

  it('fails fast and lists every problem', () => {
    expect(() => validateEnv({})).toThrow(/DB_HOST[\s\S]*JWT_SECRET/);
  });

  it('rejects a short JWT secret', () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'short' })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('enforces bcrypt cost >= 12 (NFR-8a)', () => {
    expect(() => validateEnv({ ...valid, BCRYPT_COST: '10' })).toThrow(
      /BCRYPT_COST/,
    );
  });

  it('keeps limits as exact decimal strings and rejects junk', () => {
    expect(
      validateEnv({ ...valid, DAILY_LIMIT_BASIC: '2500.50' }).DAILY_LIMIT_BASIC,
    ).toBe('2500.50');
    expect(() => validateEnv({ ...valid, DAILY_LIMIT_BASIC: '5e3' })).toThrow(
      /DAILY_LIMIT_BASIC/,
    );
  });
});
