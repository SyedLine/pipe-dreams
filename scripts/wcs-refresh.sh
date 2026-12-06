#!/bin/bash
# Daily on the Mac (launchd: ~/Library/LaunchAgents/com.syedline.pipe-dreams-refresh.plist).
# The Alberta WCS-differential API blocks GitHub runners, so this refreshes data.json
# from here and pushes ONLY when the WCS differential changed. Runs in a dedicated clone
# so it never touches the working copy. Log: ~/Library/Logs/pipe-dreams-refresh.log
set -euo pipefail
export PATH="$HOME/.local/node/bin:/usr/local/bin:/usr/bin:/bin"

MAIN="$HOME/hardisty-egress"
CLONE="$HOME/.local/share/pipe-dreams-refresh"
echo "=== $(date '+%Y-%m-%d %H:%M:%S')"

[ -d "$CLONE/.git" ] || git clone -q https://github.com/SyedLine/pipe-dreams.git "$CLONE"
cd "$CLONE"
git fetch -q origin main
git reset -q --hard origin/main

wcs() { node -e "const d=require('./public/data.json').wcsDiff;console.log(d.value+' '+d.asOf)"; }
before=$(wcs)
# Security: never execute code pulled from GitHub. Run the refresh script from the local
# working copy (copied into the clone so it writes the clone's data.json); only data comes
# from the remote. A compromised GitHub account therefore can't run code on this Mac.
cp "$MAIN/scripts/refresh-data.mjs" "$CLONE/scripts/.trusted-refresh.mjs"
node --env-file-if-exists="$MAIN/.env.local" scripts/.trusted-refresh.mjs
after=$(wcs)

if [ "$before" = "$after" ]; then
  echo "WCS diff unchanged ($after); nothing pushed"
  git checkout -q -- public/data.json
  exit 0
fi

git add public/data.json
git commit -q -m "Refresh data.json from Mac: WCS differential $after (was $before)"
git push -q origin HEAD:main
echo "Pushed: WCS diff $before -> $after"
