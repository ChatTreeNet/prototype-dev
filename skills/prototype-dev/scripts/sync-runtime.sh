#!/usr/bin/env bash
set -euo pipefail

source_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../resources/runtime" && pwd)"
if [[ $# -lt 1 || $# -gt 2 || -z "$1" || "$1" == -* ]]; then
  echo 'Usage: sync-runtime.sh <prototype-parent> [--check | --upgrade]'
  if [[ "${1:-}" == --help ]]; then exit 0; fi
  exit 1
fi
parent="$1"
mode="${2:-install}"
case "$mode" in install|--check|--upgrade) ;; *) exit 1 ;; esac
runtime="$parent/_runtime"

diff_runtime() {
  local file name failed=0
  for file in "$source_dir"/*; do
    name="${file##*/}"
    if [[ ! -f "$runtime/$name" ]] || ! cmp -s "$file" "$runtime/$name"; then
      printf '[prototype-dev] Runtime missing or different: %s\n' "$runtime/$name" >&2
      failed=1
    fi
  done
  return "$failed"
}

if [[ "$mode" == --check ]]; then
  diff_runtime
  exit
fi
mkdir -p "$parent"
lock="$parent/.prototype-runtime.lock"
mkdir "$lock"
staging=""
cleanup() {
  if [[ -n "$staging" ]]; then
    if [[ -d "$staging/previous" && ! -e "$runtime" ]]; then
      mv "$staging/previous" "$runtime" || return
    fi
    rm -rf "$staging"
  fi
  rmdir "$lock"
}
trap cleanup EXIT
staging="$(mktemp -d "$parent/.prototype-runtime.XXXXXX")"
mkdir "$staging/next"

if [[ -e "$runtime" || -L "$runtime" ]]; then
  if diff_runtime; then exit 0; fi
  if [[ "$mode" != --upgrade || ! -d "$runtime" || -L "$runtime" ]]; then
    echo '[prototype-dev] Use --upgrade for an installed directory, or update the source of a linked runtime.' >&2
    exit 1
  fi
  for file in "$source_dir"/*; do
    dest="$runtime/${file##*/}"
    if [[ -L "$dest" || ( -e "$dest" && ! -f "$dest" ) ]]; then
      echo "[prototype-dev] Runtime upgrade stopped at conflicting path $dest." >&2
      exit 1
    fi
  done
  cp -R "$runtime/." "$staging/next/"
fi
for file in "$source_dir"/*; do
  cp "$file" "$staging/next/"
  cmp -s "$file" "$staging/next/${file##*/}"
done
if [[ -d "$runtime" ]]; then mv "$runtime" "$staging/previous"; fi
mv "$staging/next" "$runtime"
echo "[prototype-dev] Runtime ready at $runtime."
