# ADR 0002: Ports for calls and outbox events for asynchronous work

Status: Accepted

## Context

Payment processing needs synchronous catalog, fee and wallet decisions. Notifications, retries and reconciliation should not run inside a customer request.

## Options

1. Direct imports and calls between implementation classes.
2. Exported ports for synchronous operations, plus transactional outbox events for asynchronous work.
3. External broker for every interaction from the first release.

## Decision

Use ports for synchronous module calls and the PostgreSQL outbox for asynchronous work. The current publisher is in-process; the outbox preserves events across process restarts and is the seam for a broker later.

## Consequences

Tests can replace ports and module internals stay isolated. Outbox delivery is at least once, so handlers must be idempotent. The in-process publisher does not provide independent service scaling.
