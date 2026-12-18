# ADR 0001: Modular monolith for the first delivery

Status: Accepted

## Context

The project needs independent business modules and consistent money operations, but the team has a short delivery window and a single deployable is required by the implementation plan.

## Options

1. Modular monolith with explicit module boundaries and one PostgreSQL transaction boundary.
2. Microservices with separate stores, broker, deployment and distributed transaction handling.

## Decision

Use a NestJS modular monolith. Modules own their domain and persistence code; cross-module dependencies use exported ports. An outbox supports asynchronous work. This keeps payment and wallet writes atomic while retaining a path to split services later.

## Consequences

Local deployment and end-to-end testing are straightforward. A module failure can affect the process, and scaling is process-wide. Splitting later requires explicit service ownership and message contracts.
