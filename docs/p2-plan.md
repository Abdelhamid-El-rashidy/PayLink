# P2 plan (Biller Catalog, Fees/Commissions, Fraud/Config)

Owner: P2. Covers T4, T5, T6, T14 from `docs/implementation-plan.pdf`.
Aligned with `docs/requirements.md` (FR-6,7,16,18,19,23,24,28, US-9/10/11/22-26/31/35),
`docs/design/domain-class.puml`, `docs/design/ER_chenn.puml`, `docs/design/pay-bill-seq.puml`,
and `docs/CONVENTIONS.md`.

## Scope / non-scope
- P2 owns: biller/service catalog, fee calculation + promotions, fraud/limit validation service,
  DB-backed config store (fees/limits, no redeploy), admin config/reporting endpoints.
- P2 does NOT own: auth guards (T1), account/wallet/ledger writes (T1-T3), payment state machine
  (T7/T10/T11), biller adapters/outbox (T12/T13), notifications (T16).
- Integration rule: depend on ports (abstract classes) exported from other modules' `index.ts`;
  never import other modules' entities/repositories.

## Architecture fit
- `biller-catalog` = Catalog module (admin CRUD + public active listing; `getPayableService` used by payment flow).
- `fees-commissions` = Fees/Commissions + Fraud/Config rules. Exposes `FeePolicy` (used by T10)
  and `PaymentValidationService` (used by T10 before hold). Promotion/config are persisted (DB),
  matching ER (`FeeRule charges Biller`, `Promotion runs Biller`).
- Money is `Money` (string/decimal, HALF_UP only in multiply/percentage). Time uses `Clock` and
  `cairoDayBounds`/`cairoDateKey` (Africa/Cairo DST-aware, per CONVENTIONS).
- Every write takes required `tx: Tx`; orchestrator (P3) owns the transaction boundary.

## T4 - Biller catalog (FR-6, FR-7) [blocks T10, T14]
### Domain (pure)
- `ServiceType` enum: `ELECTRICITY | WATER | MOBILE_TOPUP | INTERNET` (confirm names with team; values stable).
- `Biller`: id, name, protocol (`BillerProtocol`), active.
- `BillerService`: id, billerId, serviceType, name, active, minAmount, maxAmount, subscriberLabel/fields.
- `ServiceField`: key, label, type, required, pattern? (drives FR-7 "required fields").
- Invariants: `minAmount <= maxAmount`; service inactive when biller disabled for new payments; field keys unique.

### Ports / functions (signatures)
```ts
// src/modules/biller-catalog/index.ts
export type ServiceType = 'ELECTRICITY' | 'WATER' | 'MOBILE_TOPUP' | 'INTERNET';

export interface PayableService {
  serviceId: string;
  billerId: string;
  serviceType: ServiceType;
  minAmount: Money;
  maxAmount: Money;
  active: boolean;
}

export interface ActiveBillerView {
  billerId: string; name: string;
  services: Array<{ serviceId: string; name: string; serviceType: ServiceType; fields: ServiceFieldView[]; minAmount: string; maxAmount: string }>;
}

export abstract class BillerCatalogQuery {
  abstract getPayableService(serviceId: string): Promise<PayableService>; // NOT_FOUND / BILLER_INACTIVE
  abstract listActiveBillers(): Promise<ActiveBillerView[]>;
}

// application (admin)
createBiller(cmd, actor, tx?): Promise<Biller>
updateBiller(id, cmd, actor, tx?): Promise<Biller>
setBillerActive(id, active, actor, tx?): Promise<void> // audits old/new
createService(billerId, cmd, actor, tx?): Promise<BillerService>
updateService(serviceId, cmd, actor, tx?): Promise<BillerService>
setServiceActive(serviceId, active, actor, tx?): Promise<void>
```

### DB (migration, after design confirmed)
- `biller` (biller_id pk, name, protocol, active, created_at)
- `biller_service` (service_id pk, biller_id fk, service_type, name, subscriber_label, min_amount numeric(18,2), max_amount numeric(18,2), active)
- `biller_service_field` (field_id pk, service_id fk, key, label, field_type, required, pattern, sort_order)
- No balance/money movement; admin mutations audited via `AuditLogService.record(..., tx)`.

### API
- Admin: `POST/PATCH /admin/billers`, `POST/PATCH /admin/billers/:billerId/services`, `PATCH .../active` (`@Roles(ADMIN)`).
- Public: `GET /billers` active billers + services + required fields (`@Public()`).

### Tests
- Domain: min<=max, field key uniqueness, inactive biller rejects payable lookup.
- e2e: list excludes disabled; admin CRUD audited; non-admin denied.

## T5 - Fee engine + config store (FR-16, FR-23, FR-24) [blocks T6, T10, T14]
### Domain (pure, TDD)
```ts
export type FeeRule =
  | { kind: 'FIXED'; amount: Money }
  | { kind: 'PERCENT_WITH_MIN'; ratePercent: string; minimum: Money }
  | { kind: 'TIERED_FLAT'; tiers: ReadonlyArray<{ upToInclusive: Money | null; fee: Money }> };

export interface FeeQuote { billAmount: Money; fee: Money; total: Money; promotionApplied: boolean; }

export class FeeCalculator {
  static quote(billAmount: Money, rule: FeeRule, promoActive: boolean): FeeQuote;
}
```
Rule mapping (FR-16): ELECTRICITY/WATER -> FIXED 2.50; MOBILE_TOPUP -> PERCENT_WITH_MIN 1.5% min 1.00;
INTERNET -> TIERED_FLAT (<=200.00 => 2.00, >200.00 => 4.00) — confirm `<=200` boundary.
Promotion (US-23): active when `cairoDateKey(now)` is within [startDate,endDate] for that biller; fee becomes 0.00, total=billAmount.

### Ports / functions
```ts
export abstract class FeePolicy {
  abstract quote(input: { billerId: string; serviceType: ServiceType; billAmount: Money; now: Date }): Promise<FeeQuote>;
}

export abstract class FeeConfigStore {
  abstract getRuleFor(serviceType: ServiceType, billerId: string): Promise<FeeRule>;
  abstract getActivePromotion(billerId: string, onDate: string): Promise<{ feeOverride: Money } | null>;
  abstract setRule(..., actor, tx): Promise<void>;      // admin, audited
  abstract setPromotion(..., actor, tx): Promise<void>; // admin, audited
}

// commission (FR-17): 40% of serviceFee when agent present; no commission on failed/rejected
calculateAgentCommission(serviceFee: Money, hasAgent: boolean): Money
```

### Config store / LimitsConfig (FR-24)
- Add DB-backed limits (`system_limit` key/value) implementing existing `LimitsConfig` port;
  keep `EnvLimitsConfig` as fallback/seed. Bind via module provider so P3 code is unchanged.
- Tables: `fee_rule` (rule_id, biller_id nullable/service_type, kind, fixed_amount, rate_percent, min_fee, tiers_json/jsonb, updated_at),
  `promotion` (promotion_id, biller_id, start_date, end_date, fee_override, active), `system_limit` (key pk, value, updated_at).
- `updateLimit/updateFeeRule` writes DB + audit record (old/new) in same tx.

### Tests (TDD)
- fixed 2.50; 200*1.5%=3.00; 50*1.5% min 1.00; internet 150->2.00, 200->2.00, 200.01->4.00, 250->4.00.
- promo active => fee 0.00 / total=bill; promo independent per biller; date boundary by Cairo date key.
- DbLimitsConfig returns updated value after change; env fallback when row missing.

## T6 - Fraud/validation checks (FR-18, FR-19) [blocks T10 critical path]
### Service
```ts
export interface PaymentValidationInput {
  accountId: string; verificationLevel: VerificationLevel; accountStatus: 'ACTIVE'|'BLOCKED';
  blockedUntil: Date | null; total: Money; now: Date;
}

export abstract class AccountSecurityPort {      // implemented by P1 (accounts-wallet)
  getSecurityState(accountId: string, tx?: Tx): Promise<{status:'ACTIVE'|'BLOCKED'; blockedUntil: Date|null; verificationLevel: VerificationLevel}>;
  blockUntil(accountId: string, until: Date, reason: string, tx: Tx): Promise<void>;
}
export abstract class PaymentStatsPort {         // implemented by P3 (payment-processing)
  sumCompletedToday(accountId: string, day:{start:Date;end:Date}, tx?: Tx): Promise<Money>;
  countFundsHeldSince(accountId: string, since: Date, tx?: Tx): Promise<number>; // only FUNDS_HELD+
}

export class PaymentValidationService {
  constructor(deps: {limits: LimitsConfig; accounts: AccountSecurityPort; stats: PaymentStatsPort; clock: Clock}) {}
  assertPayable(input, tx?): Promise<void>; // throws DomainError(422) on first failure
}
```

### Check order (deterministic, unit-tested)
1. account blocked/manual OR `blockedUntil > now` -> `ACCOUNT_BLOCKED` (include remaining time).
2. total < minSinglePayment or > maxSinglePayment -> `AMOUNT_OUT_OF_RANGE`.
3. daily: `sumCompletedToday + total > dailyLimit(level)` (Cairo day bounds) -> `DAILY_LIMIT_EXCEEDED`.
4. velocity: `countFundsHeldSince(now-60s) >= 5` -> call `accounts.blockUntil(now+10min, reason, tx)` then throw `VELOCITY_BLOCKED`.
Notes: only payments that reached FundsHeld count (P3 port contract). Rejected/insufficient-funds/limit do not count.

### Errors to add (common/domain/errors.ts)
- `AmountOutOfRangeError(min,max,actual)`
- `DailyLimitExceededError(limit,used,attempted)`
- `VelocityBlockedError(until)` (and reuse `AccountBlockedError`)

## T14 - Admin reporting/config APIs (FR-24, FR-28)
- `GET/PATCH /admin/config/limits` and `GET/PUT /admin/config/fees` (+ promotions). Admin only, audited.
- `GET /admin/reports/daily-totals?date=YYYY-MM-DD` (Cairo day). Uses reporting port:
```ts
export abstract class ReportingPort { // P3/P1 provide
  dailyTotals(day:{start:Date;end:Date}): Promise<{paymentsCompletedCount:number; paymentsCompletedTotal:Money; feesTotal:Money; commissionsTotal:Money; topUpsTotal:Money}>;
}
```
- Until P3 lands, return a clear "not available" / wire port with stub in tests; do not fake numbers.

## Integration contract (give to teammates)
- P3 payment flow calls: `BillerCatalogQuery.getPayableService` -> `FeePolicy.quote` -> `PaymentValidationService.assertPayable` -> wallet hold. (matches pay-bill sequence)
- P3 implements `PaymentStatsPort`; P1 implements `AccountSecurityPort`.
- P2 swaps `LimitsConfig` binding to DB-backed impl but keeps abstract class name/signature.
- Public exports only via `src/modules/biller-catalog/index.ts` and `src/modules/fees-commissions/index.ts`.

## Open decisions (confirm before T4/T5 DB)
1. `ServiceType` canonical values/owner (P2 proposes enum in biller-catalog domain).
2. Internet tier boundary is inclusive `<= 200.00` (per US-22 wording) — confirm.
3. Daily limit counts completed payments total (US-25) — P3 `sumCompletedToday` must mean that.
4. `blockedUntil` is cleared/ignored on expiry by P1 account read; velocity sets it via P1 port.
5. Daily totals exact fields (FR-28 underspecified): count,total payments, fees, commissions, topups.
6. Fee rule storage: per serviceType global vs per biller override (ER shows FeeRule charges Biller).
