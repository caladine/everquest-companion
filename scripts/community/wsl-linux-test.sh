#!/usr/bin/env bash
# wsl-linux-test.sh — set up and run the Linux build of the companion inside WSL (Ubuntu), so the
# Linux side can be tested on the owner's Windows PC (owner, 2026-12-22: "we should be able to use
# WSL for testing", "make sure we script out the setup and install for wsl testing").
#
# Run it from Windows with scripts/community/wsl-linux-test.ps1, or inside WSL directly:
#   bash wsl-linux-test.sh [steps...] [--ref <git ref>]
# Steps (default: setup sync build unit):
#   deps    apt packages Electron and the engine build need (asks for your WSL sudo password once)
#   setup   Node 24 in ~/node24 and Rust (rustup) in ~/.cargo, no sudo
#   sync    a Linux-native clone at ~/eqc, checked out at the Windows clone's commit (or --ref)
#   build   npm ci, Electron, and the release engine (engined)
#   unit    the unit suite (npm test)
#   e2e     the e2e suite headless under Xvfb (npm run test:e2e)
#   app     start the app on your Windows desktop through WSLg (npm run dev)
#   appimage  build the Linux AppImage (npm run dist:linux) into ~/eqc/release/<version>
#   shots   Linux screenshots of the comparison screens into ~/eqc/tests/e2e/artifacts
#
# The clone in ~/eqc is a separate checkout: nothing here writes to the Windows clone.
set -euo pipefail

WIN_REPO="${WIN_REPO:-/mnt/c/git/everquest-companion}"
EQC="${EQC:-$HOME/eqc}"
NODE_DIR="$HOME/node24"
NODE_VERSION="${NODE_VERSION:-24}"
REF="${REF:-}"
STEPS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ref) REF="$2"; shift 2 ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) STEPS+=("$1"); shift ;;
  esac
done
[[ ${#STEPS[@]} -eq 0 ]] && STEPS=(setup sync build unit)

say() { printf '\n== %s\n' "$*"; }
use_tools() {
  export PATH="$NODE_DIR/bin:$HOME/.cargo/bin:$PATH"
}

step_deps() {
  say "apt packages (sudo)"
  sudo apt-get update
  sudo apt-get install -y \
    build-essential pkg-config curl git rsync ca-certificates xz-utils \
    xvfb xauth \
    libnss3 libgbm1 libatk-bridge2.0-0 libgtk-3-0 libxss1 libxkbcommon0 libdrm2 libsecret-1-0 \
    libasound2t64 fonts-liberation speech-dispatcher \
    || sudo apt-get install -y libasound2
}

step_setup() {
  say "Node $NODE_VERSION in $NODE_DIR"
  if [[ ! -x "$NODE_DIR/bin/node" ]] || [[ "$("$NODE_DIR/bin/node" -v)" != v$NODE_VERSION.* ]]; then
    local ver
    ver="$(curl -fsSL https://nodejs.org/dist/index.json | grep -o "\"version\":\"v$NODE_VERSION\.[0-9.]*\"" | head -1 | cut -d'"' -f4)"
    rm -rf "$NODE_DIR" && mkdir -p "$NODE_DIR"
    curl -fsSL "https://nodejs.org/dist/$ver/node-$ver-linux-x64.tar.xz" | tar -xJ -C "$NODE_DIR" --strip-components=1
  fi
  "$NODE_DIR/bin/node" -v
  say "Rust (rustup; the toolchain itself comes from engine/rust-toolchain.toml)"
  if [[ ! -x "$HOME/.cargo/bin/rustup" ]]; then
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain none --profile minimal
  fi
  "$HOME/.cargo/bin/rustup" --version
}

step_sync() {
  local ref="$REF"
  [[ -z "$ref" ]] && ref="$(git -C "$WIN_REPO" rev-parse HEAD)"
  say "clone at $EQC, checked out at $ref"
  if [[ ! -d "$EQC/.git" ]]; then
    git clone --no-checkout "$WIN_REPO" "$EQC"
  fi
  git -C "$EQC" config core.autocrlf false
  # Every branch of the Windows clone (worktree branches included: they share its object store).
  git -C "$EQC" fetch --quiet "$WIN_REPO" '+refs/heads/*:refs/remotes/win/*'
  git -C "$EQC" checkout --quiet --force "$ref"
  git -C "$EQC" log --oneline -1
}

step_build() {
  use_tools
  cd "$EQC"
  say "npm ci"
  npm ci
  npm run deps:electron
  say "release engine"
  npm run build:engine
}

step_unit() { use_tools; cd "$EQC"; say "unit suite"; npm test; }

step_e2e() {
  use_tools; cd "$EQC"; say "e2e suite under Xvfb"
  if [[ -f node_modules/electron/dist/chrome-sandbox ]] && [[ "$(stat -c %U node_modules/electron/dist/chrome-sandbox)" != root ]]; then
    sudo chown root:root node_modules/electron/dist/chrome-sandbox
    sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
  fi
  xvfb-run -a npm run test:e2e
}

step_app() { use_tools; cd "$EQC"; say "the app, on your desktop through WSLg"; npm run dev; }

step_appimage() { use_tools; cd "$EQC"; say "AppImage"; npm run dist:linux; ls -la release/*/*.AppImage; }

step_shots() {
  use_tools; cd "$EQC"; say "comparison screenshots"
  if [[ -f tests/e2e/linux-compare-shots.e2e.mts ]]; then
    xvfb-run -a npm run test:e2e -- linux-compare-shots
  else
    echo "no screenshot spec in this checkout yet (tests/e2e/linux-compare-shots.e2e.mts)"
  fi
}

for s in "${STEPS[@]}"; do
  case "$s" in
    deps|setup|sync|build|unit|e2e|app|appimage|shots) "step_$s" ;;
    *) echo "unknown step: $s (see --help)"; exit 2 ;;
  esac
done
say "done: ${STEPS[*]}"
