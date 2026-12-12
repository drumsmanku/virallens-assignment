# Start API + Web for local development (requires Postgres running)
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:api"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:web"
Write-Host "Started API (:4000) and Web (:3000) in new terminals."
