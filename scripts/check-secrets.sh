#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
scanner=ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f

scan_git() {
  docker run --rm --network none --user "$(id -u):$(id -g)" \
    --volume "$PWD:/repo:ro" "$scanner" git /repo --redact --no-banner --ignore-gitleaks-allow --gitleaks-ignore-path /repo/.gitleaksignore "$@"
}

case "${1:-history}" in
  staged) scan_git --staged ;;
  history) scan_git ;;
  worktree)
    # Local delivery checks include untracked code, without mounting real env files.
    docker run --rm --network none --user "$(id -u):$(id -g)" \
      --volume "$PWD/src:/scan/src:ro" \
      --volume "$PWD/tests:/scan/tests:ro" \
      --volume "$PWD/prisma:/scan/prisma:ro" \
      --volume "$PWD/scripts:/scan/scripts:ro" \
      --volume "$PWD/.github:/scan/.github:ro" \
      "$scanner" dir /scan --redact --no-banner
    ;;
  *) echo 'Usage: check-secrets.sh [staged|history|worktree]' >&2; exit 2 ;;
esac
