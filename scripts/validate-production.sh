#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# This project owns only disposable test containers with temporary database storage.
export POSTGRES_USER=postgres POSTGRES_PASSWORD=validation-only POSTGRES_DB=ecommerce_validation
export DATABASE_URL=postgresql://postgres:validation-only@db:5432/ecommerce_validation
export PORT=3000 GEMINI_API_KEY=ci-placeholder
export DOTENV_CONFIG_PATH=/dev/null
project="ecommerce-validation-$$"
compose=(docker compose --env-file /dev/null --project-name "$project" -f compose.yaml -f compose.validation.yaml)

cleanup() {
  "${compose[@]}" down --remove-orphans --rmi local
}
trap cleanup EXIT

# Validate both the production configuration and its isolated test override.
docker compose --env-file /dev/null -f compose.yaml config --quiet
"${compose[@]}" config --quiet

# Run migration and service tests before the expensive release-image build.
"${compose[@]}" up --wait --wait-timeout 60 db
db_address=$("${compose[@]}" port db 5432)
export TEST_DATABASE_URL="postgresql://postgres:validation-only@${db_address}/ecommerce_validation"
pnpm db:generate
pnpm test:integration

"${compose[@]}" build
"${compose[@]}" create

# Scan before executing release images or exporting a deliverable.
mapfile -t images < <("${compose[@]}" images --quiet api migrate)
if ((${#images[@]} != 2)); then
  echo 'Both runtime and migration images are required for release scanning' >&2
  exit 1
fi
for image in "${images[@]}"; do
  bash scripts/check-container.sh "$image"
done
"${compose[@]}" up --no-build --wait --wait-timeout 180

api_address=$("${compose[@]}" port api 3000)
node scripts/smoke-production.mjs "http://${api_address}"

# Export the same images that passed migrations and smoke tests before cleanup.
if [[ -n "${RELEASE_DIR:-}" ]]; then
  mkdir -p "$RELEASE_DIR"
  mapfile -t images < <("${compose[@]}" images --quiet api migrate)
  docker image inspect "${images[@]}" > "$RELEASE_DIR/images.json"
  docker image save "${images[@]}" | gzip > "$RELEASE_DIR/images.tar.gz"
  printf '%s\n' "${GITHUB_SHA:-working-tree}" > "$RELEASE_DIR/revision.txt"
  (cd "$RELEASE_DIR" && sha256sum images.tar.gz images.json revision.txt > SHA256SUMS)
fi
