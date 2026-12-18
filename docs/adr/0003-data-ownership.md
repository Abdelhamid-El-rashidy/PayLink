# ADR 0003: Module-owned data in one PostgreSQL database

Status: Accepted

## Context

The implementation plan expects one PostgreSQL deployment. Payments and wallet holds must commit atomically to prevent double charges and negative balances.

## Options

1. A database per service with eventual consistency and distributed workflow compensation.
2. One PostgreSQL database with tables and repositories owned by their modules.

## Decision

Use a shared PostgreSQL instance, with each module owning its entities, migrations and repository APIs. Other modules use ports rather than querying those entities directly. Keep payment, hold, ledger and outbox changes in the same transaction where required.

## Consequences

Money operations use database locking and local transactions. Modules can be extracted later, but this is not database-per-service architecture and cross-module constraints must remain explicit.
