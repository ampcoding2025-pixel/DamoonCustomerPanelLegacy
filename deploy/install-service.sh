#!/usr/bin/env bash
# Installs the panel's systemd unit using the selected runtime and service account.
set -euo pipefail

SERVICE_NAME="damoon-panel"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
UNIT_SRC="$REPO_ROOT/deploy/damoon-panel.service"
UNIT_DST="/etc/systemd/system/${SERVICE_NAME}.service"

if [[ ! -f "$UNIT_SRC" ]]; then
  echo "Missing $UNIT_SRC"
  exit 1
fi

APP_USER="${APP_USER:-$(whoami)}"
APP_DIR="${APP_DIR:-$REPO_ROOT}"
NODE_BIN="${NODE_BIN:-$(command -v node)}"

if [[ -z "$NODE_BIN" ]]; then
  echo "node not found in PATH"
  exit 1
fi

if [[ ! -f "$APP_DIR/dist/server.js" ]]; then
  echo "dist/server.js not found. Run: cd $APP_DIR && npm ci && npm run build"
  exit 1
fi

TMP="$(mktemp)"
sed \
  -e "s|^User=.*|User=${APP_USER}|" \
  -e "s|^Group=.*|Group=${APP_USER}|" \
  -e "s|^WorkingDirectory=.*|WorkingDirectory=${APP_DIR}|" \
  -e "s|^EnvironmentFile=-.*|EnvironmentFile=-${APP_DIR}/.env|" \
  -e "s|^ExecStart=.*|ExecStart=${NODE_BIN} dist/server.js|" \
  "$UNIT_SRC" > "$TMP"

echo "Installing ${UNIT_DST}"
echo "  User:             ${APP_USER}"
echo "  WorkingDirectory: ${APP_DIR}"
echo "  Node:             ${NODE_BIN}"
sudo cp "$TMP" "$UNIT_DST"
rm -f "$TMP"

sudo systemctl daemon-reload
sudo systemctl enable "${SERVICE_NAME}.service"
sudo systemctl restart "${SERVICE_NAME}.service"
sudo systemctl --no-pager status "${SERVICE_NAME}.service"
