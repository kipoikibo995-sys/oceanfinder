#!/bin/bash
# OceanFinder launcher (macOS / Linux), run by "START (Mac).command".
# Gets a private Node.js and Claude Code if missing, then hands over to launch.js.
set -e
NODE_VERSION=v22.14.0
HOME2="$HOME/.oceanfinder"
APP_SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP="$HOME2/app"
NODE_DIR="$HOME2/node-$NODE_VERSION"
mkdir -p "$HOME2"
printf "\n  🌊 OCEANFINDER - your AI KDP research team\n\n"

if [ ! -x "$NODE_DIR/bin/node" ]; then
  echo "  Downloading the runtime (one time, ~40 MB)..."
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) P=darwin-arm64 ;; Darwin-*) P=darwin-x64 ;; Linux-aarch64) P=linux-arm64 ;; *) P=linux-x64 ;;
  esac
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-$P.tar.gz" -o "$HOME2/node.tgz"
  tar -xzf "$HOME2/node.tgz" -C "$HOME2" && mv "$HOME2/node-$NODE_VERSION-$P" "$NODE_DIR" && rm "$HOME2/node.tgz"
fi
export PATH="$NODE_DIR/bin:$HOME/.local/bin:$PATH"

if ! command -v claude >/dev/null 2>&1; then
  echo "  Installing Claude Code (official installer)..."
  curl -fsSL https://claude.ai/install.sh | bash
fi

# keep the app in a fixed place (the downloaded folder can be deleted afterwards); keep installed packages
if [ "$APP_SRC" != "$APP" ]; then
  mkdir -p "$APP"
  for d in "$APP_SRC"/* "$APP_SRC"/.claude-plugin; do
    n="$(basename "$d")"
    if [ "$n" = engine ]; then mkdir -p "$APP/engine"; (cd "$d" && tar cf - --exclude=node_modules .) | (cd "$APP/engine" && tar xf -)
    else rm -rf "$APP/$n"; cp -R "$d" "$APP/$n"; fi
  done
fi
node "$APP/bin/launch.js" 2>>"$HOME2/setup.log"
