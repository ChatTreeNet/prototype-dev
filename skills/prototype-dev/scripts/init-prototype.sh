#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RESOURCES_DIR="$(cd "${SCRIPT_DIR}/../resources" && pwd)"

usage() {
  cat <<'EOF'
Usage: init-prototype.sh <target-prototype-dir> [--force-config]

Scaffolds or updates the prototype-dev workbench runtime inside <target-prototype-dir>:
  - dev.html        (always updated from skill resources)
  - dev-bridge.js   (always updated from skill resources)
  - wireframe.css   (always updated from skill resources for Phase 1 wireframes)
  - dev.config.js   (created from template if missing, or overwritten with --force-config)
EOF
}

if [[ $# -lt 1 ]] || [[ "${1:-}" == "-h" ]] || [[ "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

TARGET_DIR="$1"
FORCE_CONFIG="${2:-}"

mkdir -p "${TARGET_DIR}"

cp "${RESOURCES_DIR}/dev.html.template" "${TARGET_DIR}/dev.html"
cp "${RESOURCES_DIR}/dev-bridge.js" "${TARGET_DIR}/dev-bridge.js"
cp "${RESOURCES_DIR}/wireframe.css" "${TARGET_DIR}/wireframe.css"

if [[ ! -f "${TARGET_DIR}/dev.config.js" ]] || [[ "${FORCE_CONFIG}" == "--force-config" ]]; then
  cp "${RESOURCES_DIR}/dev.config.template.js" "${TARGET_DIR}/dev.config.js"
  echo "[prototype-dev] Created ${TARGET_DIR}/dev.config.js"
else
  echo "[prototype-dev] Preserved existing ${TARGET_DIR}/dev.config.js"
fi

echo "[prototype-dev] Installed dev.html, dev-bridge.js, and wireframe.css into ${TARGET_DIR}"
