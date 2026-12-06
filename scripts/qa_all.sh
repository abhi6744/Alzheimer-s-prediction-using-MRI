#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EVIDENCE="$ROOT/docs/qa/evidence"
mkdir -p "$EVIDENCE"

echo "=== 1/6 Backend static checks (ruff + mypy) ==="
cd "$ROOT/backend"
../venv/bin/ruff check --select E,F,I,UP --ignore E501 app | tee "$EVIDENCE/backend_ruff.txt"
../venv/bin/mypy app --ignore-missing-imports | tee "$EVIDENCE/backend_mypy.txt"

echo "=== 2/6 Backend pytest + coverage ==="
../venv/bin/python -m pytest tests --cov=app --cov-report=term-missing -q | tee "$EVIDENCE/backend_pytest.txt"

echo "=== 3/6 Frontend Vitest ==="
cd "$ROOT/frontend"
npx vitest run | tee "$EVIDENCE/frontend_vitest.txt"

echo "=== 4/6 Frontend tsc + oxlint + build ==="
npx tsc --noEmit | tee "$EVIDENCE/frontend_tsc.txt"
npx oxlint | tee "$EVIDENCE/frontend_lint.txt"
npm run build | tee "$EVIDENCE/frontend_build.txt"

echo "=== 5/6 Playwright E2E + axe-core (Chromium & Firefox) ==="
node e2e/run_e2e.mjs | tee "$EVIDENCE/frontend_e2e.txt"

echo "=== 6/6 Security audit (npm audit) ==="
npm audit | tee "$EVIDENCE/frontend_npm_audit.txt"

echo "ALL QA CHECKS PASSED."
