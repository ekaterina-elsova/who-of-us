@echo off
cd /d "%~dp0"
set "runtime=node"
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "runtime=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "node_modules\socket.io" call npm ci
if not exist "node_modules\socket.io" goto fail
"%runtime%" node_modules\esbuild\bin\esbuild src/app.tsx --bundle --splitting --format=esm --minify --outdir=public/build --loader:.woff2=file
if errorlevel 1 goto fail
"%runtime%" server.mjs
:fail
pause
