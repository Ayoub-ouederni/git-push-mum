#!/bin/bash
# Puts each program on its own Sprite. Addresses stay private; opening them is a separate, deliberate step.
set -euo pipefail
cd "$(dirname "$0")/.."
# SUFFIX is the end of your own addresses: https://<sprite>-<suffix>.sprites.app
ORG=${ORG:-personal} SUFFIX=${SUFFIX:-caup7} GATE=${GATE:-git-push-mum} PROD=${PROD:-approved-by-mum} CELL=${CELL:-mum-cell}
on() { local s=$1; shift; fly sprites exec -o "$ORG" -s "$s" -- "$@"; }
put() { on "$1" rm -rf "/home/sprite/app/${2:?}"; fly sprites file push -o "$ORG" -s "$1" -r -p "./$2/" "/home/sprite/app/$2/" >/dev/null; on "$1" sh -c 'printf "{\"type\":\"module\"}" > /home/sprite/app/package.json'; }

node() { on "$1" sh -c 'ls /usr/local/share/mise/installs/node/*/bin/node | tail -1'; } # the plain program, without the version manager around it

# The labels are what the grants below speak about.
labels() { for l in "$GATE porte" "$CELL cellule" "$PROD prod"; do fly sprites labels add -o "$ORG" ${l#* } "${l% *}" 2>&1 | head -1; done; }
cell() {
  echo '{"rules":[{"domain":"*","action":"deny"}]}' | fly sprites network-policy set -o "$ORG" -s "$CELL" --file - --yes # no internet at all
  local NODE; NODE=$(node "$CELL")
  put "$CELL" cell
  fly sprites services register -o "$ORG" "$CELL" run --port 8080 -e CELL_USER=nobody -- $NODE /home/sprite/app/cell/server.js | tail -1
  sleep 2; fly sprites checkpoint create -o "$ORG" -s "$CELL" --comment "clean cell" | grep -oE "v[0-9]+ created"
}
prod() {
  local NODE; NODE=$(node "$PROD")
  put "$PROD" prod
  fly sprites services register -o "$ORG" "$PROD" http --port 8080 -e PROD_DATA=/home/sprite/data -- $NODE /home/sprite/app/prod/server.js | tail -1
  fly sprites services register -o "$ORG" "$PROD" deploy --port 8081 --description "only the gate can release" | tail -1
}
gate() {
  local NODE; NODE=$(node "$GATE")
  put "$GATE" gate
  on "$GATE" bash -c 'chmod +x ~/app/gate/hooks/pre-receive; [ -x ~/bin/gitleaks ] && exit 0
    mkdir -p ~/bin ~/dl && cd ~/dl && B=https://github.com/gitleaks/gitleaks/releases/download/v8.30.1
    curl -fsSLO $B/gitleaks_8.30.1_linux_x64.tar.gz && curl -fsSLO $B/gitleaks_8.30.1_checksums.txt
    sha256sum --ignore-missing -c gitleaks_8.30.1_checksums.txt && tar xzf gitleaks_8.30.1_linux_x64.tar.gz -C ~/bin gitleaks'
  # Addresses of the connectors. The keys stay with Fly; a missing connector only switches its feature off.
  local list; list=$(on "$GATE" sprite-env connectors list)
  link() { python3 -c 'import json,sys; print(next((c["gateway_base_url"] for c in json.loads(sys.argv[1])["connections"] if sys.argv[2] in (c.get("display_name","").lower(), c["provider"], c.get("provider_account_id"))), ""))' "$list" "$1"; }
  local tg; tg=$(link telegram); [ -n "$tg" ] || { echo "no Telegram connector"; exit 1; }
  fly sprites services register -o "$ORG" "$GATE" http --port 8080 \
    -e GATE_DATA=/home/sprite/data -e GITLEAKS=/home/sprite/bin/gitleaks -e TELEGRAM_BASE="$tg" -e TELEGRAM_FILES="$(link telegram-files)" -e DEEPGRAM_BASE="$(link deepgram)" -e OPENROUTER_BASE="$(link openrouter)" -e CELL_CLEAN="${CELL_CLEAN:?name of the clean checkpoint}" \
    -e CELL_URL="http://run--$CELL.sprite.internal" -e DEPLOY_URL="http://deploy--$PROD.sprite.internal" -e SITE_URL="${SITE_URL:-https://$PROD-$SUFFIX.sprites.app}" \
    -e GATE_URL="${GATE_URL:-https://$GATE-$SUFFIX.sprites.app}" -e WORKOS_CLIENT_ID="${WORKOS_CLIENT_ID:-client_01MB55AQTTED8X0NGX4KCR9QAZ}" \
    -- $NODE /home/sprite/app/gate/server.js | tail -1
  fly sprites services restart -o "$ORG" "$GATE" http | tail -1 # registering the same command again does not reload new files
}
# At eight, in her time zone, the gate wakes up and asks about what she slept through.
alarm() {
  fly sprites automations create -o "$ORG" "$GATE" morning --cron '0 8 * * *' --timezone Africa/Tunis --exec --timeout 5m -- \
    curl -fsS -m 280 --unix-socket /home/sprite/data/gate.sock http://gate/morning
}
grants() {
  for g in "run:cellule" "sprite.restore:cellule" "sprite.checkpoint:prod" "sprite.restore:prod" "deploy:prod"; do
    fly sprites grants create -o "$ORG" "$(echo "gate-${g%%:*}-${g##*:}" | tr . -)" --service "${g%%:*}" --source-label porte --target-label "${g##*:}" 2>&1 | head -1; done
}
"$@"
