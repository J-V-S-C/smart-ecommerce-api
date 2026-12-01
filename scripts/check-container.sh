#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
image=${1:?Provide the image ID to scan}
mkdir -p .cache/trivy
docker run --rm --user "$(id -u):$(id -g)" \
  --group-add "$(stat -c %g /var/run/docker.sock)" \
  --volume /var/run/docker.sock:/var/run/docker.sock:ro \
  --volume "$PWD/.cache/trivy:/cache" \
  aquasec/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb \
  image --no-progress --cache-dir /cache --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$image"
