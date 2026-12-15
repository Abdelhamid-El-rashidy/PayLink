// Defaults for e2e/integration tests. CI and docker compose override these through real env vars.
process.env.NODE_ENV = 'test';
process.env.DB_HOST ??= 'localhost';
process.env.DB_PORT ??= '5432';
process.env.DB_USER ??= 'paylink';
process.env.DB_PASSWORD ??= 'paylink';
process.env.DB_NAME ??= 'paylink_test';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-1234';
