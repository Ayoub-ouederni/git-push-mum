#!/bin/bash
# Runs one of the son's commands inside the gate, with the gate's own settings. Example: ops/admin.sh invite --stand-in
exec fly sprites exec -o "${ORG:-personal}" -s "${GATE:-git-push-mum}" -- bash -c '
  P=$(pgrep -o -f "^/usr/local/share/mise/installs/node/[^ ]*/bin/node /home/sprite/app/gate/server.js")
  while IFS= read -r -d "" v; do case $v in GATE_DATA=*|TELEGRAM_BASE=*|WORKOS_*=*|GATE_URL=*) export "$v";; esac; done < /proc/$P/environ
  exec /usr/local/share/mise/installs/node/26.10.0/bin/node /home/sprite/app/gate/admin.js "$@"' admin "$@"
