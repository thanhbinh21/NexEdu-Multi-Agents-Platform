# Thin wrapper for Windows callers; prefers Node script for cross-platform parity.
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
if (Test-Path (Join-Path $PSScriptRoot 'kill-dev-ports.mjs')) {
  node (Join-Path $PSScriptRoot 'kill-dev-ports.mjs')
  exit $LASTEXITCODE
}
# Fallback if node script missing
# Kong owns 8000/8001 through Docker Compose; leave infrastructure ports alone.
$ports = 3000, 3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3101
foreach ($port in $ports) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    $procId = $_.OwningProcess
    if ($procId -and $procId -ne 0) {
      Write-Host "Stopping PID $procId (port $port)"
      Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
  }
}
Write-Host "Done."
