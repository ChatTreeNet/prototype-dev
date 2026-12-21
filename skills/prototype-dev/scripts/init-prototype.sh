#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RESOURCES_DIR="${SCRIPT_DIR}/../resources"

usage() {
  cat <<'EOF'
Usage: init-prototype.sh <prototype-dir> [--standalone | --plain | --shared] [--with-flow] [--with-architecture] [--force-config] [--refresh]
  --standalone  Create a self-contained workbench and index.html (default).
  --plain       Only create a clickable index.html.
  --shared      Add a workbench when the sibling _runtime is already installed.
  --with-flow   Use shared mode and add a blueprint.
  --with-architecture  Use shared mode and add a Markdown technical design view.
  --refresh     Explicitly replace standalone dev.html, dev-bridge.js and wireframe.css.
  --force-config  Replace the target's dev.config.js with the selected starter.
Install or upgrade a shared runtime separately with sync-runtime.sh.
EOF
}

fail() {
  echo "[prototype-dev] $*" >&2
  exit 1
}

target=""
mode=""
with_flow=false
with_architecture=false
force_config=false
refresh=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --shared|--with-flow|--with-architecture)
      [[ -z "$mode" || "$mode" == shared ]] || fail "Choose a single mode."
      mode=shared
      if [[ "$1" == --with-flow ]]; then with_flow=true; fi
      if [[ "$1" == --with-architecture ]]; then with_architecture=true; fi
      ;;
    --standalone|--plain)
      [[ -z "$mode" || "$mode" == "${1#--}" ]] || fail "Choose a single mode."
      mode="${1#--}"
      ;;
    --refresh) refresh=true ;;
    --force-config) force_config=true ;;
    -*) fail "Unknown option $1." ;;
    *)
      [[ -z "$target" ]] || fail "Only one target directory is supported."
      target="$1"
      ;;
  esac
  shift
done
[[ -n "$target" ]] || { usage >&2; exit 1; }
while [[ "$target" == */ ]]; do target="${target%/}"; done
[[ -n "$target" && "${target##*/}" != _runtime ]] || fail "Choose a prototype directory beside _runtime."
if [[ -d "$target" ]]; then
  target_path="$(cd "$target" && pwd -P)"
  runtime_path="$(cd "$RESOURCES_DIR/runtime" && pwd -P)"
  [[ "${target_path##*/}" != _runtime && "$target_path" != "$runtime_path" ]] ||
    fail "Choose a prototype directory beside _runtime."
fi

if [[ -L "$target/dev.html" || ( -e "$target/dev.html" && ! -f "$target/dev.html" ) ]]; then
  fail "Launcher must be a regular file."
fi
if [[ -f "$target/dev.html" ]]; then
  [[ "$mode" != plain ]] || fail "Existing workbench detected."
  if grep -Fq '../_runtime/dev-shell-ui.js' "$target/dev.html"; then
    [[ "$mode" != standalone ]] || fail "Existing launcher uses the shared runtime."
    mode=shared
  else
    [[ "$mode" != shared ]] || fail "Existing launcher is standalone. Migrate its launcher and page imports explicitly."
    mode=standalone
  fi
fi
mode="${mode:-standalone}"
if [[ "$refresh" == true ]]; then
  [[ "$mode" == standalone ]] || fail "--refresh is only for standalone runtimes."
  for file in dev-bridge.js wireframe.css; do
    [[ ! -L "$target/$file" && ( ! -e "$target/$file" || -f "$target/$file" ) ]] ||
      fail "Cannot refresh $file. Expected a regular file."
  done
fi
if [[ "$mode" == plain && "$force_config" == true ]]; then
  fail "--force-config requires a workbench."
fi
if [[ "$mode" == shared ]]; then
  parent="$(dirname "$target")"
  if ! bash "$SCRIPT_DIR/sync-runtime.sh" "$parent" --check; then
    fail "Prepare the sibling runtime with sync-runtime.sh before initializing a shared prototype."
  fi
fi

mkdir -p "$target"
copy_missing() {
  if [[ ! -e "$target/$2" && ! -L "$target/$2" ]]; then
    cp "$RESOURCES_DIR/$1" "$target/$2"
  fi
}

case "$mode" in
  plain)
    copy_missing home.html.template index.html
    echo "[prototype-dev] Open $target/index.html."
    exit 0
    ;;
  shared)
    copy_missing dev.launcher.template.html dev.html
    config_template="dev.shared.config.template.js"
    css="../_runtime/wireframe.css"
    bridge="../_runtime/bridge-core.js"
    if [[ "$with_flow" == true ]]; then copy_missing flow.html.template flow.html; fi
    if [[ "$with_architecture" == true ]]; then
      copy_missing architecture.html.template architecture.html
      copy_missing technical-design.md.template technical-design.md
    fi
    ;;
  standalone)
    if [[ "$refresh" == true ]]; then
      cp "$RESOURCES_DIR/dev.html.template" "$target/dev.html"
      cp "$RESOURCES_DIR/dev-bridge.js" "$RESOURCES_DIR/wireframe.css" "$target/"
    else
      copy_missing dev.html.template dev.html
      copy_missing dev-bridge.js dev-bridge.js
      copy_missing wireframe.css wireframe.css
    fi
    config_template="dev.config.template.js"
    css="./wireframe.css"
    bridge="./dev-bridge.js"
    ;;
esac
if [[ ! -e "$target/index.html" && ! -L "$target/index.html" ]]; then
  awk -v css="$css" -v bridge="$bridge" '
    /^<\/head>$/ { print "  <link rel=\"stylesheet\" href=\"" css "\">" }
    /^<\/body>$/ { print "  <script src=\"" bridge "\"></script>" }
    { print }
  ' "$RESOURCES_DIR/home.html.template" > "$target/index.html"
fi

if [[ "$force_config" == true || ( ! -e "$target/dev.config.js" && ! -L "$target/dev.config.js" ) ]]; then
  [[ ! -L "$target/dev.config.js" && ( ! -e "$target/dev.config.js" || -f "$target/dev.config.js" ) ]] ||
    fail "The config path must be a regular file."
  if [[ "$mode" == shared ]]; then
    views=(-e '')
    if [[ -f "$target/flow.html" ]]; then views+=(-e 's|^  // blueprint:|  blueprint:|'); fi
    if [[ -f "$target/architecture.html" && -f "$target/technical-design.md" ]]; then
      views+=(-e 's|^  // architecture:|  architecture:|')
    fi
    sed "${views[@]}" "$RESOURCES_DIR/$config_template" > "$target/dev.config.js"
  else
    cp "$RESOURCES_DIR/$config_template" "$target/dev.config.js"
  fi
else
  if [[ "$with_flow" == true ]]; then
    echo "[prototype-dev] Preserved dev.config.js. Register flow.html as the top-level blueprint if needed."
  fi
  if [[ "$with_architecture" == true ]]; then
    echo "[prototype-dev] Preserved dev.config.js. Register architecture.html and sourceMarkdown under architecture if needed."
  fi
fi
if [[ "$mode" == shared ]]; then
  echo "[prototype-dev] Serve $(dirname "$target") over HTTP and open $target/dev.html."
else
  echo "[prototype-dev] Serve $target over HTTP and open dev.html."
fi
