#!/bin/sh
# Gives the API a JWT signing secret with zero setup: uses JWT_SECRET if one was passed in,
# otherwise makes a random one on first start and keeps it in the secrets volume, so logins
# survive restarts and no two installs share a secret.
set -e
if [ -z "$JWT_SECRET" ]; then
  SECRET_FILE=/app/secrets/jwt_secret
  if [ ! -s "$SECRET_FILE" ]; then
    head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$SECRET_FILE"
    chmod 600 "$SECRET_FILE"
  fi
  JWT_SECRET=$(cat "$SECRET_FILE")
  export JWT_SECRET
fi
exec "$@"
