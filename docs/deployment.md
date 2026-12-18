# Local deployment and rollback

## Start

1. Copy `.env.example` to `.env` and set local secrets and database values.
2. Run `docker compose up --build -d`.
3. Check `GET /health` and `docker compose ps`; inspect logs with `docker compose logs -f api`.

Compose starts PostgreSQL, the mock billers, and the API. The API applies configured migrations on startup. Do not expose the development credentials or mock billers publicly.

## Rollback

Stop the stack with `docker compose down`. To roll back application code, check out the previous known-good revision and rebuild the API image. Keep the PostgreSQL volume for a code-only rollback. Migrations are not automatically reversed; take a database backup before applying a schema change and use a reviewed TypeORM migration revert or restore the backup if the schema itself must be rolled back.

## Environment comparison

| Environment | Benefits | Costs / limitations | Fit |
|---|---|---|---|
| Docker Compose on a developer machine | Reproducible services, low setup cost, fast review | One host, manual secrets and backups, no independent scaling | Current project delivery and demos |
| Managed container platform with managed PostgreSQL | Health-based restarts, managed backups, simpler operations | Recurring cost, cloud configuration and secret management | Small production deployment |
| Kubernetes with managed PostgreSQL | Flexible scaling and deployment controls | Highest operational and setup effort | Larger team/traffic; unnecessary for this deadline |

CI builds and tests the code and builds/pushes an image on eligible events. It does not deploy a live environment or perform a production health-check/rollback drill.
