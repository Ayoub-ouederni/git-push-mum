#!/bin/bash
# Real trial on the three Sprites without calling anyone: a temporary copy of the gate lives on Tokyo time.
# Usage: ops/daylight-trial.sh <folder with a git repository to push>
set -uo pipefail
ORG=${ORG:-personal} GATE=${GATE:-git-push-mum} NODE=/usr/local/share/mise/installs/node/26.10.0/bin/node
fly sprites exec -o "$ORG" -s "$GATE" --no-port-forward --timeout "${SECONDS_MAX:-90}s" -- bash -c '
  P=$(pgrep -o -f app/gate/server.js)
  while IFS= read -r -d "" v; do case $v in TELEGRAM_BASE=*|CELL_URL=*|CELL_CLEAN=*|DEPLOY_URL=*|SITE_URL=*|GITLEAKS=*) export "$v";; esac; done < /proc/$P/environ
  export GATE_DATA=$(mktemp -d /tmp/trial-XXXX) PORT=8090 ALWAYS_ASK=0 MUM_TZ=Asia/Tokyo; echo "$GATE_DATA" > /tmp/trial-folder; echo $$ > /tmp/trial-pid
  exec '$NODE' /home/sprite/app/gate/server.js' & G=$!
sleep 4; fly sprites proxy -o "$ORG" -s "$GATE" 8090 >/dev/null 2>&1 & X=$!; sleep 3
K=$(fly sprites exec -o "$ORG" -s "$GATE" -- sh -c "GATE_DATA=\$(cat /tmp/trial-folder) $NODE /home/sprite/app/gate/admin.js push-key")
git -C "$1" push "http://son:$K@127.0.0.1:8090/site.git" main 2>&1 | sed "s/$K/[key]/g"
curl -sS -m 10 http://127.0.0.1:8090/registry.json; echo
fly sprites exec -o "$ORG" -s "$GATE" -- sh -c 'kill $(cat /tmp/trial-pid)' # only the temporary copy
kill $X $G 2>/dev/null; wait 2>/dev/null
