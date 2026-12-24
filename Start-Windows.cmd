@echo off
setlocal
title FlyCut - Local Studio
pushd "%~dp0" || exit /b 1
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File ".\setup\Start-Local.ps1"
set "status=%errorlevel%"
popd
if not "%status%"=="0" pause
exit /b %status%
