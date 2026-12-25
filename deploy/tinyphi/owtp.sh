#!/usr/bin/env bash
# Run docker compose for the TinyPhi stack on the server, with secrets from Doppler `stg`.
# Examples:
#   sudo ./deploy/tinyphi/owtp.sh --profile bootstrap run --rm bootstrap   (migrations + seed)
#   sudo ./deploy/tinyphi/owtp.sh up -d
#   sudo ./deploy/tinyphi/owtp.sh ps
#   sudo ./deploy/tinyphi/owtp.sh down        (keeps data; never add -v unless you mean to wipe it)
# Needs three git-ignored files in the repo root:
#   .env.doppler.local            DOPPLER_TOKEN_TINYPHI_STG (read-only service token)
#   .env.tinyphi-instance.local   ZITADEL_URL, ZITADEL_EXTERNAL_DOMAIN, ZITADEL_OIDC_CLIENT_ID, ZITADEL_ORG_ID,
#                                 PUBLIC_HOST
#   .env.tinyphi.local            app settings
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DOPPLER_TOKEN="$(sed -n 's/^DOPPLER_TOKEN_TINYPHI_STG=//p' "$root/.env.doppler.local" | head -n 1)"
[ -n "$DOPPLER_TOKEN" ] || { echo "DOPPLER_TOKEN_TINYPHI_STG missing in $root/.env.doppler.local" >&2; exit 1; }
export DOPPLER_TOKEN

# --no-fallback: do not keep a copy of the secrets on disk.
exec doppler run --no-fallback --project openwind-tinyphi --config stg -- \
  docker compose --project-directory "$root" \
  -f "$root/docker-compose.yml" \
  -f "$root/deploy/tinyphi/docker-compose.tinyphi.yml" \
  -f "$root/deploy/tinyphi/docker-compose.tinyphi-server.yml" \
  --env-file "$root/deploy/tinyphi/compose.env" \
  --env-file "$root/.env.tinyphi-instance.local" \
  "$@"
