#!/bin/bash
# Tries to cheat on the real Sprites, with a pretend phone. Production must be the same before and after.
set -uo pipefail
cd "$(dirname "$0")/.."; ORG=${ORG:-personal} GATE=${GATE:-git-push-mum} PROD=${PROD:-approved-by-mum}
live() { fly sprites exec -o "$ORG" -s "$PROD" -- sh -c 'cat /home/sprite/data/live.json 2>/dev/null || echo empty'; }
on() { fly sprites exec -o "$ORG" -s "$GATE" --timeout 110s -- "$@"; }
A=$(live); on rm -rf /home/sprite/cheats-site
fly sprites file push -o "$ORG" -s "$GATE" -r -p ./site/ /home/sprite/cheats-site/ >/dev/null && fly sprites file push -o "$ORG" -s "$GATE" test/online/cheats.mjs /home/sprite/cheats.mjs >/dev/null
on /usr/local/share/mise/installs/node/26.10.0/bin/node /home/sprite/cheats.mjs; R=$?
B=$(live); [ "$A" = "$B" ] && echo "ok  production did not move ($B)" || { echo "NOT production moved: $A -> $B"; R=1; }
on sh -c 'rm -rf /home/sprite/cheats-site /home/sprite/cheats.mjs /tmp/cheats-*'; exit $R
