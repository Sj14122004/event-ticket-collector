#!/usr/bin/env bash
# Encore one-line installer for macOS and Linux:
#   curl -fsSL https://raw.githubusercontent.com/OWNER/REPO/main/install.sh | bash
# Installs Docker if it's missing, downloads Encore (unless run inside a copy of it), starts it
# with Docker Compose and opens it in the browser.
set -euo pipefail
REPO="${ENCORE_REPO:-OWNER/REPO}"   # set when published
BRANCH="${ENCORE_BRANCH:-main}"
DIR="${ENCORE_DIR:-$HOME/encore}"
PORT="${ENCORE_PORT:-8080}"

say() { printf '\033[31m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }
engine_up() { docker info >/dev/null 2>&1; }
SUDO=""; [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null && SUDO="sudo"

# 1. Docker
if ! command -v docker >/dev/null 2>&1; then
  case "$(uname -s)" in
    Linux)
      say "Docker is not installed. Installing Docker Engine (get.docker.com)..."
      curl -fsSL https://get.docker.com | $SUDO sh
      $SUDO systemctl enable --now docker 2>/dev/null || $SUDO service docker start || true
      ;;
    Darwin)
      command -v brew >/dev/null 2>&1 || fail "Install Docker Desktop from https://www.docker.com/products/docker-desktop/ (or Homebrew), then run this again."
      say "Docker is not installed. Installing Docker Desktop with Homebrew..."
      brew install --cask docker
      ;;
    *) fail "Unsupported system $(uname -s). Install Docker yourself, then run this again." ;;
  esac
fi

# Use sudo for docker on Linux when this user isn't in the docker group yet.
DOCKER="docker"
if ! engine_up && [ "$(uname -s)" = Linux ] && [ -n "$SUDO" ] && $SUDO docker info >/dev/null 2>&1; then DOCKER="$SUDO docker"; fi

if ! $DOCKER info >/dev/null 2>&1; then
  say "Starting Docker..."
  if [ "$(uname -s)" = Darwin ]; then open -a Docker; else $SUDO systemctl start docker 2>/dev/null || true; fi
  for _ in $(seq 1 80); do $DOCKER info >/dev/null 2>&1 && break; sleep 3; done
  $DOCKER info >/dev/null 2>&1 || fail "Docker did not start. Start Docker, then run this again."
fi
$DOCKER compose version >/dev/null 2>&1 || fail "Docker Compose v2 is missing. Update Docker, then run this again."
say "Docker $($DOCKER version --format '{{.Server.Version}}') is running."

# 2. Encore's files: this folder if it is a copy of Encore, otherwise download it.
if [ -f docker-compose.yml ]; then
  DIR="$(pwd)"
elif [ ! -f "$DIR/docker-compose.yml" ]; then
  [ "$REPO" = "OWNER/REPO" ] && fail "Set ENCORE_REPO=owner/repo, or run this inside a copy of Encore."
  say "Downloading Encore to $DIR..."
  mkdir -p "$DIR"
  curl -fsSL "https://github.com/$REPO/archive/refs/heads/$BRANCH.tar.gz" | tar -xz -C "$DIR" --strip-components=1
fi
cd "$DIR"

# 3. Build and start.
say "Building and starting Encore (the first run takes a few minutes)..."
ENCORE_PORT="$PORT" $DOCKER compose up -d --build

URL="http://localhost:$PORT"
for _ in $(seq 1 90); do curl -fsS "$URL/api/health" >/dev/null 2>&1 && break; sleep 2; done
curl -fsS "$URL/api/health" >/dev/null 2>&1 || fail "Encore didn't answer at $URL. Check: docker compose logs backend"

say "Encore is running at $URL"
say "Stop it with: docker compose down   (your data is kept)"
if [ -z "${ENCORE_NO_BROWSER:-}" ]; then
  if command -v open >/dev/null; then open "$URL"; elif command -v xdg-open >/dev/null; then xdg-open "$URL" >/dev/null 2>&1 || true; fi
fi
