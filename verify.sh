#!/usr/bin/env bash
set -euo pipefail
repo_dir=$(cd -P "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
cd "$repo_dir"

[[ $# -eq 0 ]] || { printf 'Usage: ./verify.sh\n' >&2; exit 2; }
for script in install.sh shared/macos/agent-awake setup-paseo.sh update.sh shared/sandbox-probe.sh shared/local-config.sh scripts/apply-claude-sandbox.sh; do
  bash -n "$script"
done
for script in shared/install.cjs shared/paseo-setup.cjs shared/paseo-service.cjs shared/agent-worktree-gc.cjs shared/postgres/pg-test.cjs skills/security-audit/*.cjs skills/security-audit/*/*.cjs skills/web-speed-audit/scripts/page-speed.cjs skills/ci-audit/scripts/ci-runs.cjs scripts/check-upstream.cjs; do
  node --check "$script"
done
perl -c shared/agent-heavy.pl
perl -T -c shared/agent-stop.pl
NO_COLOR=1 FORCE_COLOR=0 node --experimental-strip-types --test paseo/tool-trust/server/tool-trust.test.cjs scripts/apply-claude-sandbox.test.cjs scripts/check-upstream.test.cjs shared/install.test.cjs shared/paseo-setup.test.cjs shared/paseo-service.test.cjs shared/agent-heavy.test.cjs shared/agent-stop.test.cjs shared/agent-worktree-gc.test.cjs shared/macos/agent-awake.test.cjs shared/postgres/*.test.cjs skills/ci-audit/scripts/ci-runs.test.cjs
printf 'Toolkit checks passed. Fresh CLI/model behavior and live native reviews still require human acceptance.\n'
