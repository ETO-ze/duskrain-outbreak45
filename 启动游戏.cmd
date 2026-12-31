@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 22.12 或更新版本。
  pause
  exit /b 1
)
node.exe tools\serve.cjs --open
if errorlevel 1 pause
