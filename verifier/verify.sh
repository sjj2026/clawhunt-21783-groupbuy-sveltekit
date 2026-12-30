#!/usr/bin/env bash
# 评测入口：bash verifier/verify.sh <variant_dir>（相对包根或绝对路径）
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_DIR="$(cd "$HERE/.." && pwd)"
VARIANT="${1:-${VERIFY_VARIANT:-solution}}"

DEPS_HOME="${SK_DEPS_HOME:-/tmp/clawhunt_deps_cache/shanyeji-sveltekit-v1}"
NM=""

if [ -n "${SK_NODE_MODULES:-}" ] && [ -f "$SK_NODE_MODULES/svelte/package.json" ]; then
  NM="$SK_NODE_MODULES"
elif [ -f "$PKG_DIR/node_modules/svelte/package.json" ]; then
  NM="$PKG_DIR/node_modules"
elif [ -f "$DEPS_HOME/node_modules/svelte/package.json" ]; then
  NM="$DEPS_HOME/node_modules"
else
  mkdir -p "$DEPS_HOME"
  cp "$PKG_DIR/package.json" "$DEPS_HOME/package.json"
  if [ -f "$PKG_DIR/package-lock.json" ]; then
    cp "$PKG_DIR/package-lock.json" "$DEPS_HOME/package-lock.json"
    (cd "$DEPS_HOME" && npm ci --registry=https://registry.npmmirror.com --no-audit --no-fund >&2) || (cd "$DEPS_HOME" && npm install --registry=https://registry.npmmirror.com --no-audit --no-fund >&2)
  else
    (cd "$DEPS_HOME" && npm install --registry=https://registry.npmmirror.com --no-audit --no-fund >&2)
  fi
  NM="$DEPS_HOME/node_modules"
fi

if [ ! -f "$NM/svelte/package.json" ]; then
  echo "Dependency cache could not be prepared (svelte package not found)" >&2
  exit 3
fi

case "$VARIANT" in
  /*) ABS_VARIANT="$VARIANT" ;;
  *) ABS_VARIANT="$PKG_DIR/$VARIANT" ;;
esac
if [ ! -d "$ABS_VARIANT" ]; then
  echo "invalid variant directory: $VARIANT (resolved: $ABS_VARIANT)" >&2
  exit 2
fi
ABS_VARIANT="$(cd "$ABS_VARIANT" && pwd -P)"
echo "VERIFY_VARIANT_ABS=$ABS_VARIANT"
SK_NODE_MODULES="$NM" VERIFY_VARIANT="$ABS_VARIANT" node --test --test-reporter=tap "$PKG_DIR/verifier/verify.test.mjs"
exit $?
