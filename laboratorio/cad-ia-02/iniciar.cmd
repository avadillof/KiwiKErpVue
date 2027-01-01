@echo off
cd /d "%~dp0"
setlocal
set CAD_OPEN=1
node local.mjs
if errorlevel 1 pause
