#!/bin/bash
# Makes a new push key and puts it straight into the Mac keychain. It is never shown.
set -euo pipefail
HOST=${HOST_NAME:-git-push-mum-caup7.sprites.app}
K=$("$(dirname "$0")/admin.sh" push-key); [ ${#K} -ge 30 ]
printf 'protocol=https\nhost=%s\nusername=son\npassword=%s\n\n' "$HOST" "$K" | git -c credential.helper= -c credential.helper=osxkeychain credential approve
echo "key stored in the keychain for $HOST"
