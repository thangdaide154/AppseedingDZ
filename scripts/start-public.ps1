$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$cloudflared = Join-Path $env:LOCALAPPDATA "Programs\cloudflared\cloudflared.exe"

if (-not (Test-Path $cloudflared)) {
  Write-Host "Dang tai cloudflared..." -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $cloudflared) | Out-Null
  Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflared
}

$portOpen = Test-NetConnection -ComputerName 127.0.0.1 -Port 3005 -InformationLevel Quiet
if (-not $portOpen) {
  Write-Host "Dang khoi dong Next.js production server tren cong 3005..." -ForegroundColor Cyan
  Start-Process -FilePath "powershell.exe" -WorkingDirectory $projectRoot -ArgumentList @(
    "-NoExit",
    "-Command",
    "npm.cmd run start -- -p 3005"
  )
  Start-Sleep -Seconds 3
}

Write-Host "Dang mo Cloudflare Quick Tunnel toi http://127.0.0.1:3005 ..." -ForegroundColor Green
Write-Host "Luu y: Giu cua so nay mo trong suot thoi gian chia se link." -ForegroundColor Yellow
& $cloudflared tunnel --url http://127.0.0.1:3005 --no-autoupdate
