$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instalá Node.js 22 o superior para abrir la demo.' }
if (-not (Test-Path -LiteralPath 'node_modules/next/dist/bin/next')) { throw 'Primero ejecutá npm install en esta carpeta.' }
$env:APP_DEMO_MODE = 'true'
Write-Host 'YA Beauty Studio - demo local: http://127.0.0.1:3000'
Write-Host 'Código administrativo de demostración: 48271635'
node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3000
