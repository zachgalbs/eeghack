#!/bin/bash
# Starts the API and the Doorstep app together. If either stops, this exits so the host restarts both.
# The host's PORT belongs to the app; the API always takes 8790, where the app expects it.
WEB_PORT="${PORT:-3100}"
PORT=8790 node server/index.ts &
(cd doorstep && exec npx next start -p "$WEB_PORT") &
wait -n
exit 1
