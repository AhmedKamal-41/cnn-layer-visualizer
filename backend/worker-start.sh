#!/bin/sh
set -eu

# This entry point is reachable only through the gateway on the private network.
export CONVLENS_PRIVATE_WORKER=1

# Mounted volumes can initially belong to root. Only the job directories need write access.
if [ "$(id -u)" = 0 ]; then
    install -d -o appuser -g appuser /data/artifacts /data/state
    exec setpriv --reuid=appuser --regid=appuser --init-groups /app/start.sh
fi
exec /app/start.sh
