#!/usr/bin/env bash
set -euo pipefail

# Rebuild the unpushed, one-commit P4 delivery as the focused commit series in
# commit-all.sh. This keeps the original commit recoverable under a backup ref.

target="$(git rev-parse HEAD)"
subject="$(git log -1 --format=%s "$target")"
case "$subject" in
  "feat(p4): biller workflows and payment integrations"|\
  "feat(p4): complete biller workflows and payment integrations") ;;
  *)
    echo "Refusing to split unexpected HEAD commit: ${subject}" >&2
    exit 1
    ;;
esac

if git branch -r --contains "$target" | grep -q .; then
  echo "Refusing to rewrite a commit already contained in a remote branch." >&2
  exit 1
fi

if ! git diff --cached --quiet; then
  echo "Refusing to proceed with staged changes; unstage or commit them first." >&2
  exit 1
fi

# Permit only the replacement scripts and transcript copied after the large
# commit. Untracked scratch files are left alone and are never staged below.
while IFS= read -r line; do
  [[ -z "$line" ]] && continue
  status="${line:0:2}"
  path="${line:3}"
  if [[ "$status" != "??" && "$path" != "commit-all.sh" && \
        "$path" != "split-p4-commit.sh" && \
        "$path" != "docs/chat-transcript.md" ]]; then
    echo "Refusing to rewrite with unrelated working-tree change: ${path}" >&2
    exit 1
  fi
done < <(git status --porcelain)

base="$(git rev-parse "${target}^")"
backup="backup/p4-before-split-$(date +%Y%m%d%H%M%S)"
git branch "$backup" "$target"
echo "Backup created at ${backup}"
echo "Resetting ${target} to its parent while keeping all files in the worktree."
git reset --mixed "$base"

commit_group() {
  local message="$1"
  shift
  git add -A -- "$@"
  if git diff --cached --quiet; then
    echo "Expected changes missing for commit group: ${message}" >&2
    exit 1
  fi
  git diff --cached --stat
  git commit -m "$message" -m "AI: claude-sonnet-5.5"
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

commit_group "feat(biller-integration): add adapters and gateway" \
  package.json \
  package-lock.json \
  src/modules/biller-integration \
  src/modules/payment/application/ports/biller-gateway.port.ts \
  src/modules/payment/infrastructure/payment-biller-gateway.adapter.ts \
  test/biller-adapters.e2e-spec.ts

commit_group "feat(biller-workflow): add dispatch, callbacks and recovery" \
  src/modules/biller-workflow \
  src/modules/integration-bindings \
  src/database/migrations/1770000011000-CreateBillerWorkflowTables.ts \
  test/biller-workflow.e2e-spec.ts

commit_group "feat(notifications): add event-driven delivery and retries" \
  src/modules/notifications \
  src/database/migrations/1770000012000-CreateNotification.ts \
  test/notifications.e2e-spec.ts

commit_group "feat(reconciliation): add settlement reconciliation and review" \
  src/modules/reconciliation \
  src/database/migrations/1770000013000-CreateReconciliationTables.ts \
  test/reconciliation.e2e-spec.ts

commit_group "feat(payment): connect biller, wallet and payment query flows" \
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

commit_group "feat(admin): provide daily payment totals reporting" \
  src/modules/fees-commissions/api/admin-reports.controller.ts \
  src/modules/fees-commissions/fees-commissions.module.ts \
  src/modules/fees-commissions/infrastructure/typeorm-reporting.adapter.ts \
  test/admin-config.e2e-spec.ts

commit_group "chore(app): wire modules and enforce CI quality checks" \
  src/app.module.ts \
  src/main.ts \
  .github/workflows/ci.yml \
  tsconfig.build.json \
  README.md

commit_group "docs(p4): add architecture and delivery handoff notes" \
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
git log --oneline -10
