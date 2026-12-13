# Encore one-line installer for Windows (PowerShell):
#   irm https://raw.githubusercontent.com/OWNER/REPO/main/install.ps1 | iex
# Installs Docker Desktop if it's missing, downloads Encore (unless run inside a copy of it),
# starts it with Docker Compose and opens it in the browser.
$ErrorActionPreference = 'Stop'
$Repo   = if ($env:ENCORE_REPO) { $env:ENCORE_REPO } else { 'OWNER/REPO' }   # set when published
$Branch = if ($env:ENCORE_BRANCH) { $env:ENCORE_BRANCH } else { 'main' }
$Dir    = if ($env:ENCORE_DIR) { $env:ENCORE_DIR } else { Join-Path $HOME 'encore' }
$Port   = if ($env:ENCORE_PORT) { $env:ENCORE_PORT } else { '8080' }

function Say($text) { Write-Host "==> $text" -ForegroundColor Red }

function Test-DockerEngine {
  try { docker info --format '{{.ServerVersion}}' *> $null; return $LASTEXITCODE -eq 0 } catch { return $false }
}

# 1. Docker
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Say 'Docker is not installed. Installing Docker Desktop with winget (accept the Windows prompts)...'
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw 'winget is missing. Install Docker Desktop from https://www.docker.com/products/docker-desktop/ then run this again.'
  }
  winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Say 'Docker Desktop is installed. Windows needs a restart to finish setting it up (WSL 2).'
    Say 'Restart, open Docker Desktop once to accept its terms, then run this same command again.'
    exit 1
  }
}

if (-not (Test-DockerEngine)) {
  Say 'Starting Docker Desktop...'
  $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (Test-Path $desktop) { Start-Process $desktop }
  $deadline = (Get-Date).AddMinutes(4)
  while (-not (Test-DockerEngine)) {
    if ((Get-Date) -gt $deadline) { throw 'Docker did not start. Open Docker Desktop, wait until it says "Engine running", then run this again.' }
    Start-Sleep -Seconds 3
  }
}
Say "Docker $(docker version --format '{{.Server.Version}}') is running."

# 2. Encore's files: this folder if it is a copy of Encore, otherwise download it.
if (Test-Path (Join-Path (Get-Location) 'docker-compose.yml')) {
  $Dir = (Get-Location).Path
} elseif (-not (Test-Path (Join-Path $Dir 'docker-compose.yml'))) {
  if ($Repo -eq 'OWNER/REPO') { throw 'Set $env:ENCORE_REPO to the GitHub "owner/repo", or run this inside a copy of Encore.' }
  Say "Downloading Encore to $Dir..."
  $zip = Join-Path $env:TEMP 'encore.zip'
  $unpacked = Join-Path $env:TEMP 'encore-src'
  Invoke-WebRequest "https://github.com/$Repo/archive/refs/heads/$Branch.zip" -OutFile $zip -UseBasicParsing
  if (Test-Path $unpacked) { Remove-Item $unpacked -Recurse -Force }
  Expand-Archive $zip $unpacked
  Move-Item (Get-ChildItem $unpacked | Select-Object -First 1).FullName $Dir
  Remove-Item $zip, $unpacked -Recurse -Force -ErrorAction SilentlyContinue
}
Set-Location $Dir

# 3. Build and start.
Say 'Building and starting Encore (the first run takes a few minutes)...'
$env:ENCORE_PORT = $Port
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose failed. See the messages above.' }

$url = "http://localhost:$Port"
$deadline = (Get-Date).AddMinutes(3)
do {
  Start-Sleep -Seconds 2
  try { $ok = (Invoke-WebRequest "$url/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $ok = $false }
} until ($ok -or (Get-Date) -gt $deadline)
if (-not $ok) { throw "Encore didn't answer at $url. Check: docker compose logs backend" }

Say "Encore is running at $url"
Say 'Stop it with: docker compose down   (your data is kept)'
if (-not $env:ENCORE_NO_BROWSER) { Start-Process $url }
