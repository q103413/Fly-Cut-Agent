@echo off
setlocal
title FlyCut - Publish models
pushd "%~dp0" || exit /b 1
for /d %%d in (".tools\node-*") do if exist "%%~fd\node.exe" set "PATH=%%~fd;%PATH%"
node setup\publish-models.mjs
set "status=%errorlevel%"
popd
pause
exit /b %status%
