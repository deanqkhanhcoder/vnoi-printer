@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"

if not "%~1"=="" (
    node "%~dp0vnoi-print.mjs" %*
    exit /b %ERRORLEVEL%
)

:loop
echo.
set "INPUT="
set /p "INPUT=Dan link VNOI Wiki (hoac file .txt, Enter de thoat): "
if "!INPUT!"=="" goto :eof

node "%~dp0vnoi-print.mjs" !INPUT!
goto :loop
