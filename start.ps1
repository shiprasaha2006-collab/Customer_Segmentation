# Customer Segmentation Studio — Windows Launcher
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " Customer Segmentation Using K-Means & Hierarchical  " -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# Check Python
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Python is not installed or not in PATH." -ForegroundColor Red
    exit 1
}

# Check Node / npm
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js (npm.cmd) is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Install it with: winget install OpenJS.NodeJS.LTS" -ForegroundColor Yellow
    exit 1
}

# Start FastAPI Backend
Write-Host "[1/2] Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

Start-Sleep -Seconds 2

# Install frontend deps if needed and start Vite
if (-not (Test-Path "$Root\frontend\node_modules")) {
    Write-Host "[2/2] Installing frontend dependencies (npm install)..." -ForegroundColor Yellow
    Push-Location "$Root\frontend"
    npm.cmd install
    Pop-Location
}

Write-Host "[2/2] Starting React + Vite frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm.cmd run dev"

Write-Host ""
Write-Host "App UI:   http://localhost:5173" -ForegroundColor Cyan
Write-Host "API Docs: http://127.0.0.1:8000/docs" -ForegroundColor Cyan
