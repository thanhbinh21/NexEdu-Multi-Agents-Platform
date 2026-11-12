#!/usr/bin/env bash
set -euo pipefail

echo "Production deployment blocked: a production migration entrypoint is not configured. Development-only migration commands are intentionally not used by this deployment path." >&2
exit 1
