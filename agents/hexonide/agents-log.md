# Agent Log - hexonide (Ammen) - PayLink P4: Integrations and Ops

Repo path: agents/hexonide/agent-log.md
Created: Monday 2026-12-14
Phase 2 deadline: Friday 2026-12-18 (git tag `final`, PDF report, 8 minute demo video)
Individual discussion: from Saturday 2026-12-19 (alone: 20 minute live change with a test, then 10 minutes of questions)
AI tool: Claude Sonnet 5.5 through the claude.ai web chat (no repo access, no shell)

## 0. How this file works

The assistant cannot see the repository. The owner pastes files when asked, and the assistant answers with complete files plus blocks to append here. This file is the single source of context so nothing has to be restated.

Update protocol:

- Sections 21 (Log entries) and 20 (Decisions) are append-only.
- Sections 4 (Integration facts) and 19 (Status board) are edited in place; the assistant presents the full replacement table when they change.
- Every assistant reply that changes state ends with these blocks, in this order: `FILE:` blocks (complete files, repo-relative paths), `COMMANDS`, `COMMIT PLAN` (red, green, refactor messages), `LOG APPEND`, and `PROMPT LOG ROW` when an AI answer was wrong and got fixed.
- Keep this file under roughly 900 lines. Move old log entries to `agents/hexonide/agent-log-archive.md` when needed.

Session start prompt (paste together with this file):

```
Role: you are the implementation agent for PayLink, working as P4 (hexonide).
Context: the attached agent-log.md is authoritative. The files pasted below are the current repo state for slice <S-number>.
Task: <what to build in this session>
Constraints: follow section 2 of the log (no comments in code, no emojis anywhere, tests first, money as exact decimals). Do not edit modules owned by others; use the ports in section 7.
Output format: complete files with repo-relative paths, COMMANDS, COMMIT PLAN, LOG APPEND, PROMPT LOG ROW if relevant.
```

## 1. Mission, scope and grading relevance

PayLink is a bill-payment and wallet backend for Egypt (like Fawry). Customers and agents pay electricity, water, mobile and internet bills from a wallet. Correctness with money matters most: no double charge, no charge for a payment the biller never received, no negative balance.

Owner: P4 in docs implementation plan = Biller Integration, Notifications, Reconciliation, plus the outbox relay, worker and requery scheduler. Tasks T12, T13, T16, T17 and my share of T18 (hardening).

Teammates: P1 Platform/Auth/Accounts/Wallet/Audit, P2 Catalog/Fees/Fraud/Admin config, P3 Payments core (state machine, idempotency, orchestration, handlers). The mapping of names (Mohammad Abdulhakim, Abdelhamid) to P1-P3 is unknown; Abdelhamid appears to own DevOps (Docker Hub image).

Phase 2 grading items my work touches:

- Working system with all 8 hard cases passing (10, shared)
- TDD evidence and coverage above 70% on domain logic (10, shared)
- Design patterns with AI critique (10, shared; I supply Adapter, Factory, Command, Observer, Strategy)
- ADRs, quality analysis, event-driven evolution of Notifications and Reconciliation (10, shared)
- ElectroCo API v2 absorbed by changing only the integration (5)
- Pipeline, README, demo (shared)
- Individual discussion (10, personal)

Scope priority (cut from the bottom when time runs out):

1. Must: ElectroCo, AquaCo, TopUpNet adapters; gateway with timeout; outbox relay and dispatch; Unknown plus requery; callback endpoint with dedupe; notifications with retry; tests for hard cases 2, 3, 5, 6.
2. Should: reconciliation report (hard case 7); ElectroCo v2 change request (hard case 8); event-driven evolution plus ADRs; pattern notes.
3. Could: NetCo batch biller; email channel; support resend endpoint; integration status endpoint.

## 2. Non-negotiable rules

Owner preferences (apply to everything the assistant produces):

1. Never add comments in code. This covers `//`, `/* */`, JSDoc, TODO, `eslint-disable`, and comments in YAML, Dockerfile, SQL, shell and env files. Express intent through names, types and small functions. Markdown documents may contain prose.
2. Never use emojis anywhere: code, test names, log messages, commit messages, docs, console output.

Course rules:

3. All money uses exact decimals. Database type `numeric(18,2)`. JSON carries money as decimal strings such as "352.50". Never use `number` for money. ElectroCo v2 piasters are integers, converted through the shared Money type.
4. Business values live in configuration, never in code.
5. Name the AI tool in the commit message when AI wrote more than half of the change. Use the trailer `AI: claude-sonnet-5.5`.
6. The owner must understand every committed line. Prefer small functions and plain constructs over clever ones.
7. A teammate reviews every pull request. Never paste secrets or real personal data into an AI tool.
8. TDD evidence: for at least 3 features the history must show failing test commit, then implementation commit, then cleanup commit. Candidates: reconciliation difference detector, notification retry policy, callback deduplication, requery scheduler.
9. Do not edit modules owned by others. Needed changes there go into section 17 (coordination).

Engineering style:

10. Write TypeScript as if strict even though tsconfig is lax: explicit types, no `any`, explicit null handling, discriminated unions for results.
11. Use the Nest `Logger`, never `console`. Log `paymentRef`, never raw phone numbers or secrets.
12. Every poller or scheduled job exposes a public `runOnce()` and is disabled in tests via `SCHEDULERS_ENABLED=false`; tests call `runOnce()` explicitly.
13. Store enums as `varchar` in Postgres, not native enum types, so adding a value never needs a type migration.
14. No `synchronize: true`. Schema changes only through migrations stored in the repository.
15. Controllers are thin: validate, delegate, map. Business logic lives in services and pure domain functions. Adapters contain protocol mapping only.
16. File naming: kebab-case with role suffix: `.module.ts`, `.service.ts`, `.handler.ts`, `.adapter.ts`, `.entity.ts`, `.controller.ts`, `.dto.ts`, `.port.ts`, `.config.ts`. Unit specs sit next to the file (`*.spec.ts`); end-to-end specs live in `test/`.
17. Before every commit: `npm run format && npm run lint && npm test`.
18. Add new runtime packages to `dependencies`, not `devDependencies`, or the production image breaks. Install versions whose peerDependencies accept Nest 10 (check `npm info <package> peerDependencies`).

## 3. Repository snapshot (2026-12-14, owner's local clone)

Location: /home/hexogen/d-velopment/uni/aswe/PayLink on Fedora.

- Code is the untouched NestJS 10 starter: hello-world AppController and AppService, one unit spec, one e2e spec. There is no ORM, config module, auth, migrations, swagger, scheduler, event emitter, mock billers or feature code in this clone. Teammates' work is not visible, so everything in this plan is planned, not existing. Sync with the remote first (section 14, S0).
- package.json: @nestjs/common, core, platform-express ^10, reflect-metadata, rxjs. Dev: jest 29 with ts-jest, supertest, eslint 8, prettier 3, typescript ^5.1, @types/node ^20, @types/express ^5.
- Scripts: build, start, start:dev, lint, lint:fix, format, format:check, test (jest, rootDir `src`, regex `.spec.ts`), test:cov, test:e2e (config `test/jest-e2e.json`, regex `.e2e-spec.ts`).
- tsconfig: commonjs, ES2021, decorators and metadata on, `removeComments: true`, `strictNullChecks: false`, `noImplicitAny: false`.
- tsconfig.build.json excludes node_modules, test, dist and spec files. There is no `include`, so every `.ts` file under the repo root is compiled. A `.ts` file outside `src` and `test` changes the inferred rootDir and moves the output to `dist/src/main.js`, which breaks the Dockerfile `CMD ["node", "dist/main.js"]`. Keep all TypeScript inside `src/` and `test/`. This is why the mock billers are plain JavaScript.
- Dockerfile: multi-stage node:22-alpine, `npm ci`, `nest build`, production stage `npm ci --omit=dev`, runs as user `node`, port 3000.
- docker-compose.yml: `postgres` (postgres:16-alpine, container paylink-postgres, healthcheck, volume pgdata, port 5432) and `api` (image `abdelhamid5/paylink:latest` with `pull_policy: always`, `env_file: .env`, `DB_HOST: postgres`). `DB_PASSWORD` must be set in `.env`; `DB_NAME` defaults to paylink_db and `DB_USER` to paylink_user.
- The api image is pulled from Docker Hub, not built locally. Local code changes do not show up in `docker compose up` until CI publishes a new image. For local development run Postgres from compose and the API on the host, or keep an uncommitted `docker-compose.override.yml` that sets `build: .` on the api service.
- No mock billers, broker or worker service in compose yet.
- `lt` hides dotfiles, so `.env`, `.eslintrc`, `.prettierrc`, `.gitignore` and `.github/workflows` may exist but are not visible in the snapshot.
- docs/: `requirements.md` (US-1 to US-35, NFR-1 to NFR-9), `design/` (domain-class.puml, ER_chenn.puml, pay-bill-seq.puml, refund-seq.puml, State_diagram.puml, paylink-use-case.mmd), `prompt-log.md`, `requirements.pdf`.

Local dev commands (Fedora, Node 22 to match the Dockerfile, Docker with the compose plugin):

```
docker compose up -d postgres
npm ci
npm run start:dev
npm test
npm run test:e2e
```

For a host-run API, `.env` needs `DB_HOST=localhost`. Compose overrides it to `postgres` inside the stack.

## 4. Integration facts (fill after the first repo sync; edit in place)

| Fact | Value | Source |
|------|-------|--------|
| ORM and migration command | TBD (plan says TypeORM or Prisma, chosen in T0). Default assumption: TypeORM. Domain code never imports it; only repository classes do. | P1 |
| Money type and API | TBD (location, factory, add, compare, toString, minor units) | P1 |
| Config approach | TBD (assumed @nestjs/config) | P1 |
| Auth decorators | TBD (`@Roles`, `@Public`, current user decorator, global guard or per-controller) | P1 |
| Roles enum values | CUSTOMER, AGENT, ADMIN, SUPPORT (from plan) | plan |
| Audit service API | TBD | P1 |
| Account contact fields | TBD (phone, email, push token) | P1 |
| Biller catalog table has unique `code` column | TBD (must equal adapter codes: electroco, aquaco, topupnet, netco) | P2 |
| Payment ports and event emission | TBD (section 7 proposes the contracts) | P3 |
| paymentRef format | TBD (unique, generated by P3) | P3 |
| Test database approach | TBD (compose Postgres with a separate test database assumed) | P1 |
| Swagger setup location | TBD | P1 |
| Health endpoint owner | TBD (pipeline needs a health check) | DevOps |
| Name to P-number mapping | TBD | team |

## 5. Spec digest (only what P4 needs)

### 5.1 Billers

| Biller | Service | Protocol | Behaviour to handle |
|--------|---------|----------|---------------------|
| ElectroCo | Electricity | REST JSON | Fast (under 1 s). Inquiry by meter number. Payment confirmed immediately. Phase 2 change request: v2 API changes field names, amounts in piasters, every request signed. |
| AquaCo | Water | SOAP-style XML over HTTP | Slow (2 to 4 s). Different field names and error codes. Rejects payments above the bill amount. |
| TopUpNet | Mobile top-up | REST JSON, asynchronous | Replies "accepted" first, calls PayLink's callback URL minutes later with success or failed. |
| NetCo | Internet | Daily batch CSV (optional, Could) | No live inquiry. PayLink uploads a file once per day and receives a result file the next morning. |

The amount sent to a biller is the bill amount only. The service fee stays with PayLink; the held total is bill plus fee. Settlement comparison is also on the bill amount.

### 5.2 Payment states (P3 owns the machine; I only call ports)

Initiated to FundsHeld or Rejected. FundsHeld to SentToBiller. SentToBiller to Completed, Failed or Unknown. Unknown to Completed or Failed. Failed to Refunded. Completed, Rejected, Refunded are final. A payment in Unknown is never refunded automatically; money returns only once the system is sure the biller did not receive it.

### 5.3 Rules in my area (configuration, not code)

| Rule | Value |
|------|-------|
| Biller timeout | 10 seconds for live billers, then Unknown |
| Requery of Unknown | 3 times, after 1, 5 and 15 minutes, then wait for reconciliation |
| Notification retry | SMS or email that fails is retried 3 times, then marked undelivered (1 initial attempt plus 3 retries) |
| Day boundary | Midnight Cairo time (use IANA zone Africa/Cairo, not a fixed offset) |
| Idempotency key lifetime | 24 hours (P3) |

### 5.4 Hard cases in my area

| # | Situation | Required outcome |
|---|-----------|------------------|
| 2 | ElectroCo takes 12 s | Payment Unknown, customer told it is processing, money stays held |
| 3 | AquaCo refuses with error code | Failed, hold released, customer gets SMS with clear reason |
| 5 | SMS provider down at completion | Payment still completes; SMS retried then marked undelivered |
| 6 | TopUpNet calls callback twice with success | Completes once; second callback ignored and logged |
| 7 | Settlement file lists a payment PayLink has as Failed | Flagged in reconciliation report for support |
| 8 | New biller added | Only a new integration plus configuration; existing modules unchanged |

Hard cases 1 and 4 (idempotency, concurrency) belong to P1 and P3.

### 5.5 Requirements mapping

- Functional: FR-13 (timeout, Unknown, requery), FR-14 (TopUpNet callbacks, dedupe), FR-15 (billers), FR-22 (SMS and push), FR-23 (notification retry), FR-26 (reconciliation). Stories: US-16 to US-21, US-29, US-30, US-33.
- Non-functional: NFR-3 (biller outage isolation, tested by stopping one mock mid-run), NFR-4 (new biller touches only the integration and config), NFR-9 (restart loses no in-flight payment; Unknown payments resume their retry schedule), NFR-2 (100 payments per second; my relay and gateway must not be the bottleneck), NFR-5 (audit entries for support actions I expose), NFR-6 (70 percent line coverage on domain logic; keep logic in pure functions), NFR-8 (all endpoints need a token except register and login; the TopUpNet callback is the one exception, see D7).

## 6. Ownership and boundaries

I own: `src/billers`, `src/outbox`, `src/notifications`, `src/reconciliation`, `mock-billers/`, shared contract files listed in section 7, and my migrations.

I consume from others (through ports, never by importing their internals):

| Need | From | Port |
|------|------|------|
| Apply outcomes to a payment (sent, complete, fail, unknown) | P3 | PaymentOutcomePort |
| Read payments (by ref, by biller and day, stale ones) | P3 | PaymentQueryPort |
| Recipient contact details | P1 | AccountContactPort |
| Audit entries for support actions | P1 | AuditService (shape TBD) |
| Auth guards, `@Roles`, `@Public` | P1 | decorators |
| Money type | P1 | common/money |
| Biller codes and names | P2 | catalog table `code` column; event payloads carry `billerCode` and `billerName` |

I provide to others:

| Provided | To | How |
|----------|----|-----|
| `OutboxWriter.add(event, transactionContext)` | P3 (T10, T11) | OutboxModule; deliver in S0 because P3's pay-bill orchestration needs it |
| `BillerGateway.inquire` and `isAvailable` | P3 (inquiry flow) | BillersIntegrationModule |
| Domain events consumed by notifications | P3 emits | event contract below |
| Callback and reconciliation endpoints | support, admin | REST |

Fallbacks while teammates are unfinished: in-memory fakes of each port in `test/support/fake-ports.ts`, so every slice of mine is testable alone.

## 7. Architecture

Style: layered and hexagonal modular monolith (brief requirement). Ports are owned by the consumer. Modules talk through ports and through outbox events, never through each other's tables.

### 7.1 Nest modules (the split avoids a circular import with P3)

- `OutboxModule`: outbox table, writer, relay, publisher. No dependency on payments.
- `BillersIntegrationModule`: adapters, registry, gateway, HTTP client. No dependency on payments. P3 imports it for inquiry.
- `BillersWorkflowModule`: dispatch handler, requery, in-doubt sweeper, callbacks. Imports payments ports, integration module and outbox. Only AppModule imports it.
- `NotificationsModule`: event listener, notification rows, channel senders, dispatcher, controller.
- `ReconciliationModule`: detector, import service, scheduler, controller. Imports payments ports and the integration module.

### 7.2 Target tree for my code

```
mock-billers/
  Dockerfile
  package.json
  index.js
  server.js
  lib/state.js
  lib/control.js
  billers/electroco.js
  billers/aquaco.js
  billers/topupnet.js
  billers/netco.js
src/
  common/ports/payment-outcome.port.ts
  common/ports/payment-query.port.ts
  common/ports/account-contact.port.ts
  common/events/payment-events.ts
  outbox/
    outbox.module.ts
    outbox-event.entity.ts
    outbox-writer.service.ts
    outbox-relay.service.ts
    event-publisher.port.ts
    in-process-event.publisher.ts
  billers/
    billers-integration.module.ts
    billers-workflow.module.ts
    config/billers.config.ts
    contracts/biller-adapter.ts
    contracts/biller-errors.ts
    adapters/electroco/
    adapters/aquaco/
    adapters/topupnet/
    adapters/netco/
    runtime/biller-adapter.registry.ts
    runtime/biller-gateway.service.ts
    runtime/biller-http-client.ts
    runtime/concurrency-guard.ts
    dispatch/biller-dispatch.handler.ts
    dispatch/in-doubt.sweeper.ts
    requery/requery-attempt.entity.ts
    requery/requery-schedule.handler.ts
    requery/requery.service.ts
    requery/requery.scheduler.ts
    callbacks/topupnet-callback.controller.ts
    callbacks/callback.service.ts
    callbacks/biller-callback.entity.ts
    audit/biller-request.entity.ts
  notifications/
    notifications.module.ts
    domain/notification-channel.ts
    domain/notification-retry-policy.ts
    channels/sms.sender.ts
    channels/push.sender.ts
    channels/email.sender.ts
    templates/payment-templates.ts
    notification.entity.ts
    payment-event.listener.ts
    notification-dispatcher.service.ts
    notifications.controller.ts
  reconciliation/
    reconciliation.module.ts
    domain/difference-detector.ts
    domain/reconciliation-report.ts
    settlement-import.service.ts
    reconciliation.service.ts
    reconciliation.scheduler.ts
    reconciliation.controller.ts
    entities/
test/
  support/start-mock-billers.ts
  support/fake-ports.ts
  hard-cases/
```

Each module exposes a public surface through an `index.ts` barrel; other modules import only from the barrel.

### 7.3 Biller contract (proposed; freeze after S1)

```ts
export type ResponseMode = 'SYNCHRONOUS' | 'ASYNC_CALLBACK' | 'BATCH';

export interface BillerCapabilities {
  responseMode: ResponseMode;
  supportsLiveInquiry: boolean;
  pendingDeadlineMs: number;
}

export interface InquiryRequest {
  subscriberRef: string;
  requestedAmount?: Money;
}

export type InquiryResult =
  | { found: true; amountDue: Money; customerName?: string }
  | { found: false; reason: 'NOT_FOUND' | 'INVALID_SUBSCRIBER' };

export interface BillerPaymentRequest {
  paymentRef: string;
  subscriberRef: string;
  amount: Money;
}

export type BillerPaymentResult =
  | { outcome: 'CONFIRMED'; billerReference?: string }
  | { outcome: 'REFUSED'; reasonCode: string; reasonMessage: string }
  | { outcome: 'PENDING' }
  | { outcome: 'UNKNOWN'; cause: string };

export interface SettlementRecord {
  paymentRef: string;
  amount: Money;
  paidAt: Date;
}

export interface BillerAdapter {
  readonly code: string;
  readonly capabilities: BillerCapabilities;
  inquire(request: InquiryRequest): Promise<InquiryResult>;
  pay(request: BillerPaymentRequest): Promise<BillerPaymentResult>;
  queryStatus(paymentRef: string): Promise<BillerPaymentResult>;
  fetchSettlement(date: string): Promise<SettlementRecord[]>;
}
```

Adapters return business outcomes as results and throw `BillerTimeoutError`, `BillerUnavailableError` or `BillerProtocolError` (all extend `BillerTechnicalError`) for technical problems. `BillerGateway` is the only entry point for the rest of the system:

```ts
export class BillerGateway {
  isAvailable(billerCode: string): boolean;
  capabilitiesOf(billerCode: string): BillerCapabilities;
  inquire(billerCode: string, request: InquiryRequest): Promise<InquiryResult>;
  pay(billerCode: string, request: BillerPaymentRequest): Promise<BillerPaymentResult>;
  queryStatus(billerCode: string, paymentRef: string): Promise<BillerPaymentResult>;
  fetchSettlement(billerCode: string, date: string): Promise<SettlementRecord[]>;
}
```

Gateway behaviour: looks up the adapter in the registry; enforces the timeout (`AbortSignal.timeout` in the HTTP client plus a `Promise.race` guard); converts any technical error in `pay` and `queryStatus` into `{ outcome: 'UNKNOWN', cause }` and never throws for biller trouble; limits in-flight calls per biller (concurrency guard with fast failure, `BillerBusyError`); records every call in `biller_requests`. `inquire` lets `BillerTechnicalError` propagate so P3 can answer with a clear 502 or 503.

### 7.4 Ports I need from others (proposed; negotiate with P3 and P1)

```ts
export const PAYMENT_OUTCOME_PORT = Symbol('PAYMENT_OUTCOME_PORT');
export const PAYMENT_QUERY_PORT = Symbol('PAYMENT_QUERY_PORT');
export const ACCOUNT_CONTACT_PORT = Symbol('ACCOUNT_CONTACT_PORT');

export type OutcomeSource =
  | 'BILLER_RESPONSE'
  | 'REQUERY'
  | 'CALLBACK'
  | 'SETTLEMENT'
  | 'BATCH_RESULT';

export interface FailureReason {
  code: string;
  message: string;
}

export interface PaymentSnapshot {
  paymentRef: string;
  accountId: string;
  billerCode: string;
  subscriberRef: string;
  billAmount: Money;
  serviceFee: Money;
  totalAmount: Money;
  state: PaymentState;
  sentToBillerAt?: Date;
}

export interface OutcomeResult {
  applied: boolean;
  state: PaymentState;
}

export interface PaymentOutcomePort {
  markSentToBiller(paymentRef: string): Promise<PaymentSnapshot | null>;
  complete(paymentRef: string, source: OutcomeSource): Promise<OutcomeResult>;
  fail(paymentRef: string, reason: FailureReason, source: OutcomeSource): Promise<OutcomeResult>;
  markUnknown(paymentRef: string, cause: string): Promise<OutcomeResult>;
}

export interface PaymentQueryPort {
  findByRef(paymentRef: string): Promise<PaymentSnapshot | null>;
  findByBillerAndDate(billerCode: string, date: string): Promise<PaymentSnapshot[]>;
  findByBillerAndState(
    billerCode: string,
    state: PaymentState,
    olderThan?: Date,
  ): Promise<PaymentSnapshot[]>;
}

export interface AccountContact {
  accountId: string;
  phone: string;
  email?: string;
  pushToken?: string;
}

export interface AccountContactPort {
  getContact(accountId: string): Promise<AccountContact | null>;
}
```

Semantics: all outcome methods are idempotent. `applied: false` means the payment was already past that transition (duplicate callback, late requery). `markSentToBiller` returns null when the payment is not in FundsHeld (duplicate event delivery). `fail` makes P3 release the hold and move to Refunded in one transaction. If P3's real API differs, I write a thin anti-corruption adapter in my module instead of reshaping P3's code.

### 7.5 Event contract (proposed; P3 emits, I consume)

```ts
export const PaymentEventType = {
  INITIATED: 'payment.initiated',
  COMPLETED: 'payment.completed',
  FAILED: 'payment.failed',
  UNKNOWN: 'payment.unknown',
  REFUNDED: 'payment.refunded',
} as const;

export interface PaymentEventPayload {
  paymentRef: string;
  accountId: string;
  agentId?: string;
  billerCode: string;
  billerName: string;
  subscriberRef: string;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  state: string;
  failureReason?: string;
  refundKind?: 'AUTOMATIC' | 'MANUAL';
}
```

Events are written to the outbox in the same database transaction as the state change. Delivery is at least once, so every handler must be idempotent.

### 7.6 Outbox and event transport

- Table `outbox_events` with lease columns. The relay claims rows with `FOR UPDATE SKIP LOCKED`, sets `locked_until`, commits, then dispatches outside any transaction (biller calls are slow; no transaction may stay open during them).
- Relay loop: every `OUTBOX_POLL_INTERVAL_MS`, claim up to `min(OUTBOX_BATCH_SIZE, concurrency - inFlight)` events, dispatch each through a bounded pool without waiting for the whole batch before the next poll. On success set `sent_at`. On failure increment `attempts`, set `next_attempt_at` with exponential backoff; after `OUTBOX_MAX_ATTEMPTS` mark the row dead (dead letter, visible in logs).
- Transport sits behind `EventPublisher.publish(event)`. Phase 2a: `InProcessEventPublisher` calls `EventEmitter2.emitAsync(type, event)`; handlers are `@OnEvent` methods. Phase 2b: `BrokerEventPublisher` pushes to BullMQ on Redis and a consumer re-emits locally in the worker process, so handlers stay unchanged.
- `@nestjs/event-emitter` can swallow handler errors by default (`suppressErrors`); declare handlers with `suppressErrors: false` so failures reach the relay. Verify against the installed version.

### 7.7 Patterns and where they live

| Pattern | Location | Real problem solved | Naive "before" version to commit first (for the report) |
|---------|----------|---------------------|---------------------------------------------------------|
| Adapter | `billers/adapters/*` | Four incompatible protocols behind one interface | n/a |
| Factory (registry) | `runtime/biller-adapter.registry.ts` | Pick adapter by biller code; disabled billers absent | `switch` on biller code inside the gateway |
| Command | `requery/` | Retries as persisted, schedulable, executable units | inline `setTimeout` retries in the dispatch handler |
| Observer | `@OnEvent` handlers in notifications and workflow | Notifications react to payment events; payments never call notifications | direct call from payment flow to notification service |
| Strategy | `notifications/channels/*` (and settlement parsers per adapter) | Per-channel sending without branching | `if` chain on channel in NotificationService |

For two or three of these, commit the naive version first, then the AI refactor, and keep the AI prompt, answer and my critique for the pattern notes.

## 8. Flows

### 8.1 Dispatch to a biller (`payment.initiated`)

1. Relay claims the event; `BillerDispatchHandler` receives it.
2. Reserve capacity for the biller in the concurrency guard. If none, throw `BillerBusyError`; the relay retries the event later with backoff and other billers are unaffected.
3. `outcome.markSentToBiller(paymentRef)`. Null means duplicate delivery: stop.
4. `gateway.pay(...)` with `billAmount` and `paymentRef`. Never throws for biller trouble.
5. Record the call in `biller_requests`.
6. CONFIRMED: `outcome.complete(ref, 'BILLER_RESPONSE')`. REFUSED: `outcome.fail(ref, {code, message}, 'BILLER_RESPONSE')`. UNKNOWN: `outcome.markUnknown(ref, cause)`. PENDING: no state change (TopUpNet accepted, NetCo queued).
7. Release capacity in `finally`.

The handler never touches the wallet; P3's handlers capture or release holds.

### 8.2 Unknown, requery, in-doubt sweep

- P3's `markUnknown` emits `payment.unknown`. `RequeryScheduleHandler` inserts three rows in `requery_attempts` at now plus 1, 5 and 15 minutes (delays from config; unique on payment_ref and attempt_no so redelivery is harmless).
- `RequeryScheduler.runOnce()` every `REQUERY_POLL_INTERVAL_MS`: claim due PENDING attempts (skip locked plus lease). If the payment is no longer Unknown, mark SKIPPED. Else `gateway.queryStatus`: CONFIRMED completes, REFUSED fails with source REQUERY, anything else marks the attempt INCONCLUSIVE. "Not found at biller" is inconclusive, never a failure.
- After the third inconclusive attempt nothing more happens; reconciliation resolves the payment.
- `InDoubtSweeper.runOnce()` every `IN_DOUBT_SWEEP_INTERVAL_MS`: for each registered biller, payments in SentToBiller older than `pendingDeadlineMs + IN_DOUBT_GRACE_MS` go to `markUnknown('NO_RESPONSE_DEADLINE')`. This covers a process crash between steps 3 and 6 of 8.1 and TopUpNet callbacks that never arrive. Everything needed to resume lives in the database, which is what satisfies NFR-9.
- `pay` is never re-sent. Only `queryStatus` is retried.

### 8.3 TopUpNet callback (`POST /callbacks/topupnet`)

1. Public route; authenticate with the shared secret header (D7). Wrong secret: 401, recorded as REJECTED_AUTH, no state change.
2. Insert a `biller_callbacks` row with raw payload.
3. Unknown paymentRef: resolution UNKNOWN_REFERENCE, log a warning, return 200 so the biller stops retrying.
4. Known: `success` calls `outcome.complete(ref, 'CALLBACK')`, `failed` calls `outcome.fail(ref, reason, 'CALLBACK')`.
5. `applied: false` means duplicate: set `is_duplicate` and resolution DUPLICATE, log it, no further effect. Concurrent duplicates serialize on P3's row lock.

### 8.4 Notifications

1. `PaymentEventListener` handles `payment.completed`, `payment.failed`, `payment.unknown` and, for manual refunds only, `payment.refunded` (D13). Automatic refunds are already covered by the failed notice.
2. For each enabled channel (default SMS and PUSH) insert a `notifications` row with rendered body and recipient from `AccountContactPort`. Unique on (payment_ref, event_type, channel) makes redelivery harmless.
3. `NotificationDispatcher.runOnce()` claims due PENDING rows and calls the channel sender (Strategy). Success: DELIVERED. Failure: `NotificationRetryPolicy.next(retryCount)` returns a delay or gives up. After 3 retries the row becomes UNDELIVERED. Payment state is never touched.
4. Support can resend an UNDELIVERED notification manually; the system never resends it automatically.
5. Providers are simulated. The default senders log the message; a failure switch (config) and test overrides produce hard case 5.

### 8.5 Reconciliation (nightly, Africa/Cairo)

1. `ReconciliationScheduler` (default 01:30) or `POST /reconciliation/runs` picks each enabled biller and a date.
2. `gateway.fetchSettlement(billerCode, date)` returns records; store a `settlement_files` row (unique on biller and date) and `settlement_entries`. If the fetch fails the file status is MISSING and nothing is auto-resolved.
3. Load PayLink payments for that biller and Cairo day through `PaymentQueryPort.findByBillerAndDate`.
4. Pure `DifferenceDetector` compares them:

| PayLink state | In settlement file | Result |
|---------------|--------------------|--------|
| Completed, same amount | yes | matched |
| Completed, different amount | yes | difference AMOUNT_MISMATCH |
| Completed | no | difference PAYLINK_ONLY |
| Unknown | yes | auto-resolve: `outcome.complete(ref, 'SETTLEMENT')` |
| Unknown | no | auto-resolve: `outcome.fail(ref, ..., 'SETTLEMENT')` only if file status IMPORTED and payment older than `RECON_UNKNOWN_GRACE_MINUTES` |
| Failed, Refunded or Rejected | yes | difference BILLER_ONLY (hard case 7); no automatic action |
| no payment with that ref | yes | difference UNKNOWN_REFERENCE |

5. Persist differences with review_status OPEN. Report per biller shows FULLY_MATCHED, HAS_DIFFERENCES or FILE_MISSING.
6. Support marks a difference REVIEWED with a note; this never changes ledger entries. Write an audit entry for the review.

### 8.6 NetCo batch (Could)

- NetCo `pay()` returns PENDING; the payment stays SentToBiller. Biller disabled by config means not registered, so `gateway.isAvailable('netco')` is false and P3 rejects with "service unavailable" and no hold.
- Midnight Cairo job: select NetCo payments in SentToBiller not yet in any batch, build CSV (`reference,subscriber,amount`), upload, record `netco_batches` and `netco_batch_items`.
- Morning job: download the result file (`reference,status,reason`), apply each row through the outcome port with source BATCH_RESULT (PAID completes, REJECTED fails), flag unknown references for reconciliation. The result file also feeds settlement comparison for NetCo.
- `pendingDeadlineMs` for NetCo is about 48 hours so the sweeper does not touch queued payments.

## 9. Mock billers (`mock-billers/`)

Plain JavaScript, zero dependencies, `node:http`. One container, one process, one port per biller. Exports `startMockBillers({ ports })` returning `{ stop, ports }`; port 0 picks random free ports so Jest e2e tests start it in-process. A Dockerfile and `package.json` live inside the folder; compose builds it with context `./mock-billers`.

Ports: control 4000, ElectroCo 4001, AquaCo 4002, TopUpNet 4003, NetCo 4004. State is in memory. Payment endpoints are idempotent on the reference.

### 9.1 Wire contracts

| Biller | Operation | Request | Response |
|--------|-----------|---------|----------|
| ElectroCo v1 | GET /v1/bills?meterNumber= | none | 200 `{meterNumber, amountDue:"350.00", customerName}`; 404 `{error:"METER_NOT_FOUND"}` |
| ElectroCo v1 | POST /v1/payments | `{reference, meterNumber, amount}` | 200 `{status:"PAID", electroRef}`; 422 `{status:"REFUSED", errorCode, errorMessage}` |
| ElectroCo v1 | GET /v1/payments/:reference | none | 200 `{status:"PAID"}` or `{status:"REFUSED"}`; 404 if unknown |
| ElectroCo v1 | GET /v1/settlement?date= | none | 200 `[{reference, amount, paidAt}]` |
| ElectroCo v2 | same paths under /v2 | JSON fields `meter_no`, `payment_ref`, `amount_piasters` (integer, 350.00 EGP is 35000); responses `amount_due_piasters`, `state`, `ec_ref`; settlement `{payment_ref, amount_piasters, paid_at}` | every request needs headers `X-Timestamp` (epoch seconds) and `X-Signature` = hex HMAC-SHA256 over `timestamp.METHOD.pathWithQuery.rawBody` using `ELECTROCO_SIGNING_SECRET`; mismatch or skew over 300 s gives 401 `{error:"BAD_SIGNATURE"}` |
| AquaCo | POST /ws (XML, header `SOAPAction`: GetBill, SubmitPayment, GetPaymentStatus, GetSettlement) | envelope with `AccountNo`, `PaymentId`, `Amount` | envelope with `BillAmount`, `Status`; faults carry `FaultCode` and `FaultString` |
| AquaCo faults | codes | AQ-101 account not found, AQ-204 amount exceeds bill amount, AQ-301 account suspended, AQ-500 internal error | adapter maps to plain-language reasons |
| AquaCo latency | random 2000 to 4000 ms | configurable by `AQUACO_LATENCY_MIN_MS` and `AQUACO_LATENCY_MAX_MS` (tests use 0) | |
| TopUpNet | POST /v1/topups | `{reference, msisdn, amount, callbackUrl}` | 202 `{status:"ACCEPTED", topupRef}`; 422 invalid msisdn |
| TopUpNet | GET /v1/topups/:reference | none | `{status:"PENDING" or "SUCCESS" or "FAILED"}`; 404 if unknown |
| TopUpNet callback | POST callbackUrl with header `X-TopUpNet-Secret` | `{reference, status:"success" or "failed", reason?}` | PayLink answers 200 |
| TopUpNet | GET /v1/settlement?date= | none | `[{reference, amount, paidAt}]` |
| NetCo | PUT /v1/batches/:batchId (text/csv, header `reference,subscriber,amount`) | CSV | 201 |
| NetCo | GET /v1/batches/:batchId/result | none | 404 until released, then CSV `reference,status,reason` with status PAID or REJECTED |

TopUpNet mock calls back automatically after `callbackDelayMs` (default 3000, adjustable; the brief says minutes but demos need seconds).

### 9.2 Control API (port 4000)

| Endpoint | Purpose |
|----------|---------|
| POST /control/:biller/mode `{mode, delayMs?, code?}` | mode is one of normal, delay, refuse, error, down. `down` closes the listener so connections are refused (NFR-3). `error` returns 500. |
| POST /control/reset | restore all defaults and clear state |
| POST /control/topupnet/callback `{reference, status, times}` | fire callbacks now, used for the duplicate test (hard case 6) |
| POST /control/:biller/settlement/entries `{reference, amount, paidAt}` | inject a settlement entry (hard case 7) |
| POST /control/netco/release-results | make the result file available |
| GET /control/:biller/received | what the mock has seen, for assertions |
| GET /control/health | liveness |

Design the mock so the ElectroCo v2 routes exist from the first mock commit. Then the change-request commit touches only `src/billers/adapters/electroco/**` and configuration (state this explicitly in the report, listing the mock as test infrastructure).

### 9.3 Compose additions to hand to the DevOps owner

```yaml
  mock-billers:
    build:
      context: ./mock-billers
    container_name: paylink-mock-billers
    environment:
      TOPUPNET_CALLBACK_SECRET: ${TOPUPNET_CALLBACK_SECRET:?Set TOPUPNET_CALLBACK_SECRET in .env}
      ELECTROCO_SIGNING_SECRET: ${ELECTROCO_SIGNING_SECRET:-local-signing-secret}
    ports:
      - "4000:4000"
```

The api service gets `ELECTROCO_BASE_URL: http://mock-billers:4001`, `AQUACO_BASE_URL: http://mock-billers:4002`, `TOPUPNET_BASE_URL: http://mock-billers:4003`, `NETCO_BASE_URL: http://mock-billers:4004`, `TOPUPNET_CALLBACK_URL: http://api:3000/callbacks/topupnet`, and `depends_on` mock-billers. Phase 2b adds `redis` and a `worker` service that reuses the api image with `command: ["node", "dist/worker.js"]`.

## 10. Data model (tables I own; one migration file per slice, no edits to others' migrations)

Money columns `numeric(18,2)`. Enums as varchar. Timestamps `timestamptz`.

| Table | Key columns and constraints |
|-------|------------------------------|
| outbox_events | id bigserial, event_type, aggregate_ref, payload jsonb, created_at, next_attempt_at, locked_until, attempts, last_error, sent_at, dead_at. Index on (sent_at, next_attempt_at). |
| requery_attempts | id, payment_ref, attempt_no, scheduled_at, status (PENDING, DONE, SKIPPED), outcome, executed_at. Unique (payment_ref, attempt_no). |
| biller_requests | id, payment_ref, biller_code, request_type (INQUIRY, PAY, STATUS, SETTLEMENT, BATCH_UPLOAD), outcome, duration_ms, error, created_at. |
| biller_callbacks | id, biller_code, external_ref, result, raw_payload jsonb, received_at, is_duplicate, resolution (APPLIED, DUPLICATE, UNKNOWN_REFERENCE, REJECTED_AUTH). |
| notifications | id, account_id, payment_ref, event_type, channel, recipient, body, state (PENDING, DELIVERED, UNDELIVERED), retry_count, next_attempt_at, locked_until, last_error, created_at, delivered_at. Unique (payment_ref, event_type, channel). |
| settlement_files | id, biller_code, settlement_date, status (IMPORTED, MISSING, FAILED), imported_at. Unique (biller_code, settlement_date). |
| settlement_entries | id, file_id, payment_ref, amount, paid_at. |
| reconciliation_differences | id, file_id, biller_code, settlement_date, payment_ref, difference_type, paylink_state, paylink_amount, biller_amount, review_status (OPEN, REVIEWED), note, reviewed_by, reviewed_at. Unique (file_id, payment_ref, difference_type). |
| netco_batches, netco_batch_items | batch id, batch_date, file_name, status; item batch_id and unique payment_ref. |

Postgres pool size matters for NFR-2: ask P1 to set the pool to at least 50 connections.

## 11. Configuration keys (typed config object in `billers.config.ts` and siblings; defaults here)

| Key | Default |
|-----|---------|
| BILLER_TIMEOUT_MS | 10000 |
| BILLER_MAX_CONCURRENCY | 150 |
| IN_DOUBT_SWEEP_INTERVAL_MS | 30000 |
| IN_DOUBT_GRACE_MS | 30000 |
| TOPUPNET_PENDING_DEADLINE_MINUTES | 15 |
| NETCO_PENDING_DEADLINE_HOURS | 48 |
| REQUERY_DELAYS_MINUTES | 1,5,15 |
| REQUERY_POLL_INTERVAL_MS | 5000 |
| OUTBOX_POLL_INTERVAL_MS | 200 |
| OUTBOX_BATCH_SIZE | 200 |
| OUTBOX_CONCURRENCY | 300 |
| OUTBOX_LEASE_SECONDS | 60 |
| OUTBOX_MAX_ATTEMPTS | 8 |
| NOTIFICATION_CHANNELS_ENABLED | SMS,PUSH |
| NOTIFICATION_RETRY_DELAYS_SECONDS | 10,60,300 (number of retries equals the list length) |
| NOTIFICATION_POLL_INTERVAL_MS | 2000 |
| RECONCILIATION_CRON | 0 30 1 * * * |
| RECONCILIATION_TIMEZONE | Africa/Cairo |
| RECON_UNKNOWN_GRACE_MINUTES | 60 |
| NETCO_ENABLED | false |
| NETCO_BATCH_CRON, NETCO_RESULT_CRON | 0 0 0 * * *, 0 0 7 * * * |
| ELECTROCO_BASE_URL, AQUACO_BASE_URL, TOPUPNET_BASE_URL, NETCO_BASE_URL | set in compose |
| ELECTROCO_API_VERSION, ELECTROCO_SIGNING_SECRET | 1, none (introduced by the v2 change) |
| TOPUPNET_CALLBACK_URL, TOPUPNET_CALLBACK_SECRET | set in compose and `.env` |
| SCHEDULERS_ENABLED | true (false in tests) |

Secrets never get committed; provide `.env.example` entries with placeholder values.

## 12. REST endpoints I add (OpenAPI decorated: `@ApiTags`, `@ApiOperation`, response DTOs)

| Method and path | Roles | Purpose |
|-----------------|-------|---------|
| POST /callbacks/topupnet | public plus shared secret | TopUpNet asynchronous result |
| POST /reconciliation/runs | ADMIN, SUPPORT | run reconciliation for a biller and date |
| GET /reconciliation/reports/:date | ADMIN, SUPPORT | unified report per biller |
| GET /reconciliation/differences | ADMIN, SUPPORT | filter by status, biller, date |
| PATCH /reconciliation/differences/:id/review | SUPPORT | mark reviewed with note (audited) |
| GET /notifications/me | CUSTOMER, AGENT | own notifications, paginated |
| GET /notifications | SUPPORT | search by paymentRef |
| POST /notifications/:id/resend | SUPPORT | manual resend of an undelivered notification (audited) |
| GET /billers/integration-status | ADMIN | adapters, in-flight counts, last errors (Could) |
| POST /netco/batches/run | ADMIN | manual batch trigger (Could) |

## 13. Tests

Strategy: unit specs for pure logic (detector, retry policy, mappers, registry, requery decisions); adapter specs against the in-process mock; end-to-end specs in `test/hard-cases/` against Postgres plus in-process mocks using real Nest modules, with P1 and P3 ports faked until their code lands.

A shared adapter conformance helper (`describeBillerAdapterContract`) runs the same checks against every adapter: inquiry found and not found, pay confirmed, pay refused, technical failure mapped to UNKNOWN through the gateway, queryStatus, settlement parsing. A new biller reuses it.

| Item | Test | Method |
|------|------|--------|
| Hard case 2 | `hc2-biller-timeout.e2e-spec.ts` | mock `delay` 12000 (or timeout lowered to 300 ms in test config) with an assertion that the production default is 10000; payment Unknown, funds still held, notification created |
| Hard case 3 | `hc3-biller-refusal.e2e-spec.ts` | AquaCo `refuse` AQ-204; payment Failed then Refunded, hold released, SMS body carries the plain-language reason |
| Hard case 5 | `hc5-sms-provider-down.e2e-spec.ts` | failing SMS sender override; payment Completed; SMS retried 3 times then UNDELIVERED; push still delivered |
| Hard case 6 | `hc6-duplicate-callback.e2e-spec.ts` | send callback twice; one charge; second row `is_duplicate`; log entry |
| Hard case 7 | `hc7-settlement-mismatch.e2e-spec.ts` | inject entry for a Failed payment; difference BILLER_ONLY in report |
| Hard case 8 | `hc8-new-biller.spec.ts` plus ElectroCo v2 diff | register a test double adapter with no other change; v2 commit evidence |
| NFR-3 | `nfr3-biller-isolation.e2e-spec.ts` | mock `down` for ElectroCo mid-run; AquaCo payments still complete with normal latency |
| NFR-9 | compose-based test | drive payment to Unknown, restart the api container, assert the requery schedule resumes and resolves |

Hard cases 1 and 4 and the load test (NFR-2) are owned by P3 and P1 or DevOps; I supply the mock `delay` and latency modes.

## 14. Implementation slices

Definition of done for every slice: failing test committed first; implementation; refactor commit; `npm run format && npm run lint && npm test` clean; OpenAPI decorators on controllers; migration if tables change; no comments, no emojis; LOG APPEND written; PROMPT LOG ROW if AI output was wrong.

| Slice | When | Scope |
|-------|------|-------|
| S0 Foundation | Mon | Fetch and inspect the remote; fill section 4. Install deps: @nestjs/config (if absent), @nestjs/schedule, @nestjs/event-emitter, @nestjs/swagger, class-validator, class-transformer, fast-xml-parser. Create shared ports and event files. Build `OutboxModule` (entity, writer, relay, in-process publisher, migration) and hand `OutboxWriter` to P3. Create `mock-billers/` skeleton with ElectroCo v1 and v2 plus control API. Send the compose snippet to DevOps. |
| S1 Adapters and gateway | Mon | Contracts, errors, HTTP client with timeout, registry, concurrency guard, gateway, ElectroCo v1, AquaCo, TopUpNet adapters, contract test helper, `biller_requests`. |
| S2 Dispatch, requery, callbacks | Tue | Dispatch handler, requery schedule handler, requery service and scheduler, in-doubt sweeper, callback controller and service, migrations. Hard cases 2, 3, 6, NFR-9 pieces. |
| S3 Notifications | Tue | Listener, templates, channel senders, retry policy (TDD), dispatcher, controller, migration. Hard case 5. |
| S4 Reconciliation | Wed | Detector (TDD), settlement import, service, scheduler, controller, migration. Hard case 7. |
| S5 ElectroCo v2 | Wed | Separate branch and pull request touching only `adapters/electroco/**` and configuration (plus `.env.example`). Record the exact file list for the report. Hard case 8 evidence. |
| S6 NetCo | Wed or Thu (Could) | Adapter, batch job, result job, tests. Drop if behind. |
| S7 Event-driven evolution | Thu | Decision point Thursday morning. Tier 1 (fallback): keep in-process event bus plus outbox, write the ADR honestly. Tier 2: Redis plus BullMQ, `BrokerEventPublisher`, consumer, `src/worker.ts` entry, compose `redis` and `worker`. Notifications and Reconciliation run in the worker. Draft the ADRs. |
| S8 Hardening and docs | Thu to Fri | NFR-3 and NFR-9 tests, pattern notes, ADRs, prompt log, report sections, demo script. Team merge freeze Thursday night; Friday is for the tag, report and video. |

Order of cuts when behind: integration status endpoint, email channel, NetCo, Tier 2 broker, support resend.

## 15. Discussion readiness (20 minute live change)

Likely changes: new biller, new notification channel, new fee rule (P2's module; read `src/fees` before 19 Dec and rehearse adding one rule). Rehearse playbooks A and B on a clean checkout under 15 minutes each.

### Playbook A: add a biller (example code `waterco`)

1. Create `src/billers/adapters/waterco/waterco.adapter.ts` implementing `BillerAdapter` with `code`, `capabilities`, and the four methods. Reuse `BillerHttpClient`; map technical errors to the shared error classes.
2. Add the adapter class to the `BILLER_ADAPTERS` provider list in `billers-integration.module.ts`.
3. Add its base URL (and secret if any) to `billers.config.ts` and `.env.example`.
4. Ensure a biller row with the same `code` exists in the catalog (seed or admin API).
5. Test: add `waterco.adapter.spec.ts` calling `describeBillerAdapterContract`; add a mock route in `mock-billers/billers/` only if the real mock lacks one.
6. Run `npm test -- waterco` then `npm run lint`.

Nothing in payments, fees, wallet or notifications changes. That is the NFR-4 argument.

### Playbook B: add a notification channel (example `WHATSAPP`)

1. Add the value to `notifications/domain/notification-channel.ts`.
2. Create `notifications/channels/whatsapp.sender.ts` implementing `NotificationChannelSender` (`channel` property and `send(message)` that throws on failure).
3. Add it to the `NOTIFICATION_CHANNEL_SENDERS` provider list in `notifications.module.ts`.
4. Add template text for the channel in `templates/payment-templates.ts`.
5. Enable with `NOTIFICATION_CHANNELS_ENABLED=SMS,PUSH,WHATSAPP`. If the recipient field differs, extend `AccountContactPort` use in the listener.
6. Test: sender spec plus one dispatcher case proving retry and UNDELIVERED for the new channel.

### Playbook C: change timing or retry behaviour

Edit configuration keys only (section 11); the retry policy and schedules read them. Adjust the matching spec to the new numbers.

### Playbook D: new settlement or file format for an existing biller

Edit the biller's `fetchSettlement` parser inside its adapter folder; the detector and report are format-agnostic.

## 16. Documentation duties (graded; collect material as I build)

- Pattern notes (5 patterns team-wide, mine listed in 7.7): problem, code before, AI refactoring prompt and answer, my critique, final code, plus a table mapping pattern to folders.
- ADRs in `docs/adr/` (team needs 3 minimum, each comparing at least 2 options): architecture style, module communication, data ownership. I draft: module communication (ports plus outbox events plus EventEmitter2, alternatives: direct calls, broker from day one) and event-driven evolution (in-process bus versus Redis and BullMQ versus separate microservices). Include the one-page analysis of performance, availability and modifiability.
- Prompt log (`docs/prompt-log.md`): table columns ID, Date, Author, Stage, Tool and model, Prompt, Summary of answer, Verdict and why. At least 5 new entries, including at least 5 AI suggestions rejected or fixed with reasons. Candidates are collected in section 21 as they happen.
- Report: the ElectroCo v2 changed-file list, test and coverage numbers, AI lessons with numbers from the prompt log.
- Fix cheaply: the pay-bill sequence diagram currently sends TopUpNet "accepted" to Unknown (see D3) and shows the worker doing wallet work (see D8).

## 17. Coordination and open items

1. First action each session: `git fetch && git log --oneline origin/main -20`, list `src/`, paste the relevant files, then update section 4.
2. P3: agree the three ports (7.4) and the event contract (7.5), event emission inside the state-change transaction, and `paymentRef` format. Biller `code` column on the catalog table (P2).
3. P3 needs `OutboxWriter` early; I deliver it in S0.
4. P1: `@Public()` decorator for the callback route, `@Roles`, AccountContactPort, audit API, Postgres pool size, test database setup, Money API.
5. DevOps: compose additions (9.3), `.env.example` keys, `/health` endpoint, whether CI builds `mock-billers/`, who owns the k6 load script, and whether the api image tag used locally rebuilds on push.
6. Packages: add dependencies in one early pull request to limit `package-lock.json` conflicts; always rebase and re-run `npm ci` after merges.
7. Abdelhamid's earlier chat explored microservices; the brief and implementation plan call for a modular monolith with Notifications and Reconciliation evolved afterwards. Confirm the team follows the plan and record it in an ADR.

## 18. Framework primer (for the owner, who is new to NestJS)

- Module: `@Module({ imports, providers, controllers, exports })` groups related classes. A class is usable in another module only if its module exports it and the other module imports it.
- Provider: a class marked `@Injectable()`; Nest creates one instance and injects it into constructors by type. For interfaces use a token (`Symbol`) with `@Inject(TOKEN)` and bind it with `{ provide: TOKEN, useClass: Impl }`.
- Controller: `@Controller('path')` with `@Get`, `@Post`, `@Patch` methods; `@Body()`, `@Param()`, `@Query()` read input; DTO classes with class-validator decorators validate it through `ValidationPipe`.
- Guards decide access (`@UseGuards`, custom `@Roles`); `@Public()` opts a route out of a global guard.
- Scheduling: `@Interval(ms)` and `@Cron(expr, { timeZone })` from @nestjs/schedule.
- Events: `EventEmitter2.emitAsync(name, payload)` and `@OnEvent(name)` handlers.
- Testing: `Test.createTestingModule({ providers: [...] }).compile()`, `moduleRef.get(Class)`, `.overrideProvider(TOKEN).useValue(fake)` swaps real implementations for fakes; supertest drives HTTP in e2e.

## 19. Status board (edit in place)

| Slice | Status | Notes |
|-------|--------|-------|
| S0 Foundation | done | Shared ports, outbox, configuration and local mocks are present |
| S1 Adapters and gateway | done | ElectroCo, AquaCo and TopUpNet adapters; NetCo remains optional |
| S2 Dispatch, requery, callbacks | done | Dispatch workflow, retries, unknown resolution and callback endpoint |
| S3 Notifications | done | Outbox-driven SMS/push dispatch, retry and undelivered state |
| S4 Reconciliation | done | Settlement reconciliation and review API |
| S5 ElectroCo v2 | done | v2 protocol path and mock are present |
| S6 NetCo | not included | Optional Could item |
| S7 Event-driven evolution | done | PostgreSQL outbox with in-process publisher; see ADR 0002 |
| S8 Hardening and docs | in progress | DB-backed e2e passed; load target and live deploy/rollback are not evidenced |

## 20. Decisions and spec conflicts (append-only; status: proposed or agreed)

| ID | Topic | Decision | Reason | Status |
|----|-------|----------|--------|--------|
| D1 | Amount sent to biller | Bill amount only, never total | Fee belongs to PayLink; AquaCo rejects amounts above the bill | proposed |
| D2 | Technical failures | Timeout, 5xx, connection refused all map to UNKNOWN, never FAILED | Brief: refund only when sure the biller did not receive it. Optional later refinement: connection refused before any byte is sent could safely map to REFUSED | proposed |
| D3 | TopUpNet "accepted" (spec conflict: pay-bill sequence diagram sends it to Unknown, US-17 and US-20 and the state diagram keep SentToBiller) | Stay SentToBiller; sweeper moves to Unknown after `TOPUPNET_PENDING_DEADLINE_MINUTES` | Matches brief and stories; update the sequence diagram | proposed |
| D4 | Outbox | Lease-based claim, at-least-once delivery, idempotent handlers, no open transaction during biller calls | Slow biller calls and NFR-2 | proposed |
| D5 | Event transport | EventEmitter2 behind `EventPublisher`; BullMQ later behind the same port | Brief: events first, broker in Phase 2 | proposed |
| D6 | Module split | Integration module separate from workflow module | Avoids circular import with P3 | proposed |
| D7 | Callback authentication (spec conflict with NFR-8 "every endpoint needs a token") | Shared secret header compared in constant time; route is `@Public()` | A biller cannot hold a user JWT; document as the single exception | proposed |
| D8 | Who touches the wallet | P3 handlers behind PaymentOutcomePort, not my worker | Matches implementation plan T11; sequence diagram shows the same behaviour compressed | proposed |
| D9 | Unknown payments in settlement (spec conflict: US-33 flags them, brief and state diagram resolve them) | Found in file: complete. Absent and file imported and grace elapsed: fail then refund. Flag only Failed, Refunded, Rejected and unknown references | Brief is authoritative; tell the requirements author to adjust US-33 | proposed |
| D10 | Mock billers | Plain JavaScript in `mock-billers/`, separate container and package | Keeps tsc rootDir intact; Dockerfile per runnable component | proposed |
| D11 | Enum storage | varchar columns | New values need no type migration | proposed |
| D12 | Time zone | `Africa/Cairo` IANA zone for day boundaries and crons | Stories say UTC+2 but Egypt observes summer time | proposed |
| D13 | Refund notices | Notify on `payment.failed` (text states funds were released); on `payment.refunded` only when `refundKind` is MANUAL | Avoid two messages for one automatic refund | proposed |
| D14 | Settlement source | Pull through `fetchSettlement`; manual import endpoint only if time permits | Keeps parsing inside adapters | proposed |

## 21. Log entries (append below; newest last)

Entry template:

```
### YYYY-MM-DD HH:MM - slice or topic
Done: ...
Files: ...
Tests: ...
Decisions: D-ids added or changed
Next: ...
Prompt log candidates: ...
```

### 2026-12-14 - Initial plan written
Done: context distilled from student brief, implementation plan, requirements.md (US-1 to US-35, NFR-1 to NFR-9), design pack, prompt log and the repo snapshot. Architecture, slices, contracts, mock design, playbooks and open items recorded above.
Files: this file only.
Tests: none yet.
Decisions: D1 to D14 proposed.
Next: S0. Owner syncs the repository, pastes `git log`, the `src/` tree and files named in section 4, so the assistant can fill the integration facts and start with the shared ports, outbox module and mock-billers skeleton.
Prompt log candidates: none yet.

### 2026-12-18 - P4 integration and final audit
Done: connected payment processing to wallet and biller adapters, implemented payment inquiry and daily totals reporting, verified the PostgreSQL e2e suite, and added delivery/design notes.
Files: payment integration bindings, payment wallet/biller adapters, workflow/outbox/notification/reconciliation modules, migrations, docs and CI.
Tests: PostgreSQL e2e: 14 suites / 120 tests passed. Earlier unit run: 45 suites / 425 tests passed. Final build/lint/format and coverage checks pending.
Decisions: D1-D14 remain the implementation choices; ADRs record modular-monolith, port/outbox, and data ownership decisions.
Next: finish final checks and hand off uncommitted changes.
Prompt log candidates: entries 4-8 record five AI suggestions/implementation decisions fixed after repository and database evidence.
