# PayLink engineering conventions

Rules that apply to every module. They exist so that four people can build one modular monolith
without surprises. If a rule blocks you, raise it in the PR instead of working around it.

## 1. Module layout

```
src/
  common/            shared kernel: Money, errors, Clock, Cairo time, UnitOfWork, filter, interceptor
  config/            env validation, LimitsConfig port
  database/          TypeORM options, data-source (CLI), migrations/
  modules/<module>/
    domain/          pure TypeScript: entities' rules, value objects, enums. NO Nest / TypeORM imports
    application/     use-case services, ports (abstract classes)
    infrastructure/  *.entity.ts, repositories, adapters
    api/             controllers + DTOs
    index.ts         the ONLY file other modules may import from
```

- Other modules import a module only through its `index.ts` (its public interface), never deep paths.
- Coverage (>= 70%, NFR-6) is measured on `**/domain/**` only, so keep business logic there.
- Enum names and values are spelled exactly as in `docs/design/domain-class.puml`.

## 2. Naming

- Tables: singular snake_case matching the ER diagram entities (`account`, `wallet`, `ledger_entry`, `payment`).
- Columns: snake_case (automatic through the naming strategy). Primary keys use the ER names
  (`account_id`, `wallet_id`, `entry_id`) mapped to an `id` property: `@PrimaryColumn({ name: 'account_id' }) id`.
- Migrations live in `src/database/migrations`, one per change, never edited after merge.
  Generate/run: `npm run migration:run`, `npm run migration:revert`.

## 3. Money

- Use `Money` from `common/domain/money` everywhere. Never use JS `number` arithmetic for money.
- API and JSON carry money as strings: `"352.50"`. DB columns are `numeric(18,2)` with `moneyTransformer`.
- `Money.of` rejects more than 2 decimals; rounding happens only in `multiply` / `percentage` (HALF_UP).
- Piasters (ElectroCo v2) are converted only inside that biller adapter: `Money.fromPiasters` / `toPiasters`.

## 4. Time

- Inject `Clock`; never call `new Date()` in domain or application code. Tests use `FakeClock`.
- Store UTC instants (`timestamptz`). Business days use `cairoDayBounds(now)` (Africa/Cairo, DST-aware,
  a day can be 23 or 25 hours). Promotion dates compare with `cairoDateKey(now)`.

## 5. Transactions

- The orchestrator opens ONE transaction with `UnitOfWork.run(tx => ...)` and passes `tx` to every call.
- Wallet, ledger, audit and outbox write methods take a **required** `tx: Tx` parameter. They never open
  their own transaction and never fall back to a default connection.

## 6. Errors and HTTP

- Throw `DomainError` subclasses from `common/domain/errors`; do not throw HTTP exceptions in domain code.
- Every error leaves the API as `{ "error": { "code", "message", "details?" } }`.
- Status mapping: validation 400, no/invalid token 401, wrong role 403, not found 404,
  duplicate/idempotency conflict 409, business-rule rejection 422 (`INSUFFICIENT_FUNDS`, `ACCOUNT_BLOCKED`, ...).
- Idempotency: the request body field is named `idempotencyKey` (as in the pay-bill sequence diagram).
- Never log request bodies, headers, passwords, OTPs or tokens.

## 7. Auth (from T1)

- A global guard protects every route. Opt out only with `@Public()` (register, login, `/health`,
  and signature-verified biller callbacks).
- Roles: `CUSTOMER`, `AGENT`, `ADMIN`, `SUPPORT`. Use `@Roles(...)` and `@CurrentUser()`.

## 8. Ledger rules (from T3)

- A balance changes only by appending a ledger entry through `LedgerService.append(entry, tx)`.
  That one method also writes the matching audit record, which keeps ledger : audit at 1 : 1 (NFR-5).
- Ledger and audit rows are append-only (DB trigger rejects UPDATE/DELETE). Corrections are new entries.
- Entry `amount` is always positive; direction comes from the type:

| Type | available | held |
|---|---|---|
| TOP_UP | +a | |
| HOLD_PLACED | -a | +a |
| HOLD_CAPTURED | | -a |
| HOLD_RELEASED | +a | -a |
| FEE_CREDIT (fee wallet) | +a | |
| COMMISSION_CREDIT (agent wallet) | +a | |
| REFUND (completed payment only) | +a | |

## 9. Tests

- Unit tests next to the code (`*.spec.ts`): `npm test`, with coverage `npm run test:cov`.
- Integration/e2e tests in `test/` against a real Postgres: `npm run test:e2e`.
- TDD evidence is graded: commit the failing test first, then the code, then the cleanup.

## 10. CI

Both jobs need the env vars from `.env.example` and a Postgres service for e2e:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env: { POSTGRES_USER: paylink, POSTGRES_PASSWORD: paylink, POSTGRES_DB: paylink_test }
        ports: ['5432:5432']
        options: >-
          --health-cmd "pg_isready -U paylink" --health-interval 5s --health-timeout 5s --health-retries 10
    env:
      DB_HOST: localhost
      DB_USER: paylink
      DB_PASSWORD: paylink
      DB_NAME: paylink_test
      JWT_SECRET: ci-secret-ci-secret-ci-secret-ci-secret
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm run test:cov        # fails below 70% on domain code
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v4
        with: { name: coverage, path: coverage }
```

## 11. Decisions to confirm with the team

| # | Decision | Needs |
|---|---|---|
| 1 | Failed payment writes only `HOLD_RELEASED`; `REFUND` is used only for a manual refund of a Completed payment | P3 |
| 2 | `captureHold(total, paymentId, { serviceFee, agentCommission?, agentAccountId? }, tx)` writes capture + fee + commission entries atomically | P3, P2 |
| 3 | A seeded system account/wallet receives `FEE_CREDIT` | all |
| 4 | Staff (ADMIN, SUPPORT) live in a `credential` table; `AccountType` stays CUSTOMER/AGENT | all |
| 5 | P3 exposes `sumCompletedToday`; P1 exposes `sumTopUps` | P2, P3 |
| 6 | Manual refund = a `RefundRequest`; the payment stays COMPLETED | P3 |
| 7 | TypeORM + required `tx` parameter | all |
| 8 | `AuditLogService.record({ actorId, actorRole, action, entityType, entityId, oldValue?, newValue?, reason?, referenceId }, tx)` | all |
| 9 | Cairo day bounds use the IANA zone, not a fixed +2 | P2, P3 |
| 10 | TopUpNet callback is `@Public()` + HMAC signature guard | P4 |
| 11 | Limits are read through the `LimitsConfig` port; P2 swaps in the DB-backed store | P2 |
