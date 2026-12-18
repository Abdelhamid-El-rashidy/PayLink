# Pattern notes

| Pattern | Problem and use here | Trade-off |
|---|---|---|
| Ports and adapters | Payment needs wallet and biller behavior without coupling application logic to TypeORM or protocol clients. Ports live in application code; adapters implement them. | More interfaces and wiring to maintain. |
| Transactional outbox | A process can fail after a database commit but before publishing an event. Store the event with the business change and relay it later. | Delivery is at least once; consumers need idempotency. |
| State machine | Payment outcomes must follow a restricted lifecycle. `PaymentState` and transition checks centralize those rules. | New states require updating transitions, persistence and tests together. |
| Idempotency key | Client retries must not create a second payment. The key and request fingerprint are persisted with the payment outcome. | Reusing a key for different input must return a conflict. |
| Adapter/registry | Billers expose different HTTP, SOAP and asynchronous protocols. Each adapter maps its protocol to common gateway results. | Protocol-specific behavior remains in adapters and requires contract tests. |

The implementation uses these patterns in `src/modules/payment`, `src/modules/biller-integration`, `src/modules/outbox`, and `src/modules/biller-workflow`. The course evidence should pair each row with the relevant before/after diff and the author's critique of generated suggestions.
