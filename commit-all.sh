#!/usr/bin/env bash
set -euo pipefail

branch="feat/p4-integrations"
if git show-ref --verify --quiet "refs/heads/${branch}"; then
  git switch "${branch}"
else
  git switch -c "${branch}"
fi

commit_group() {
  local message="$1"
  shift
  git add -A -- "$@"
  if git diff --cached --quiet; then
    echo "Skipping empty group: ${message}"
    return
  fi
  git diff --cached --stat
  git commit -m "$message"
}

commit_group "feat(common): add outbox and workflow primitives" \
  src/common/events \
  src/common/ports \
  src/common/infrastructure/env-readers.ts \
  src/common/infrastructure/lease-claim.ts \
  src/common/infrastructure/periodic-runner.ts \
  src/common/infrastructure/periodic-runner.spec.ts \
  src/common/infrastructure/scheduler-settings.ts \
  src/modules/outbox \
  src/database/migrations/1770000010000-CreateOutboxEvent.ts

commit_group "feat(mock-billers): add protocol mocks and local Compose services" \
  mock-billers \
  docker-compose.yml \
  .env.example

commit_group "feat(billers): add protocol adapters and gateway" \
  package.json \
  package-lock.json \
  src/modules/biller-integration \
  src/modules/payment/application/ports/biller-gateway.port.ts \
  src/modules/payment/infrastructure/payment-biller-gateway.adapter.ts \
  test/biller-adapters.e2e-spec.ts

commit_group "feat(workflow): add asynchronous dispatch and callback recovery" \
  src/modules/biller-workflow \
  src/modules/integration-bindings \
  src/database/migrations/1770000011000-CreateBillerWorkflowTables.ts \
  test/biller-workflow.e2e-spec.ts

commit_group "feat(notifications): add outbox-driven delivery and retries" \
  src/modules/notifications \
  src/database/migrations/1770000012000-CreateNotification.ts \
  test/notifications.e2e-spec.ts

commit_group "feat(reconciliation): add settlement review workflow" \
  src/modules/reconciliation \
  src/database/migrations/1770000013000-CreateReconciliationTables.ts \
  test/reconciliation.e2e-spec.ts

commit_group "feat(payment): connect wallet, biller, query and outcome flows" \
  src/modules/payment \
  src/database/migrations/1730000000000-t1-auth-accounts-wallet.ts \
  src/database/migrations/1730000002000-t2-uuid-ossp-extension.ts \
  src/database/migrations/1770000000000-CreateAuditLog.ts \
  src/database/migrations/1770000001000-CreateBillerCatalog.ts \
  src/database/migrations/1770000002000-CreateFeeConfigAndLimits.ts \
  src/database/migrations/1770000003000-t3-wallet-ledger.ts \
  src/database/migrations/1770000014000-CreateSystemFeeWallet.ts \
  src/database/migrations/1770000015000-CreatePaymentStateHistory.ts \
  test/idempotency.e2e-spec.ts \
  test/payment-hard-cases.e2e-spec.ts \
  test/support

commit_group "feat(admin): implement daily payment totals report" \
  src/modules/fees-commissions/api/admin-reports.controller.ts \
  src/modules/fees-commissions/fees-commissions.module.ts \
  src/modules/fees-commissions/infrastructure/typeorm-reporting.adapter.ts \
  test/admin-config.e2e-spec.ts

commit_group "chore(app): wire modules and verify local deployment in CI" \
  src/app.module.ts \
  src/main.ts \
  .github/workflows/ci.yml \
  tsconfig.build.json \
  README.md

commit_group "docs(p4): add architecture, delivery and handoff notes" \
  agents/hexonide/agents-log.md \
  docs/prompt-log.md \
  docs/adr \
  docs/architecture-quality.md \
  docs/chat-transcript.md \
  docs/delivery-report.md \
  docs/deployment.md \
  docs/patterns.md \
  commit-all.sh \
  split-p4-commit.sh

git status --short
