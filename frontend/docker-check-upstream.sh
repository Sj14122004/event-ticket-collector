#!/bin/sh
# Stops with a clear message, instead of an nginx error, when API_UPSTREAM isn't set.
if [ -z "$API_UPSTREAM" ]; then
  echo "API_UPSTREAM is not set. Set it to the API's address, e.g. https://encore-api.onrender.com (no trailing slash)." >&2
  exit 1
fi
