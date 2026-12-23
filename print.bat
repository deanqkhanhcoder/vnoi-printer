@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not "%~1"=="" (
    node "%~dp0vnoi-print.mjs" %*
    exit /b %ERRORLEVEL%
)

if not exist "%~dp0links.txt" (
    echo Khong tim thay file links.txt!
    pause
    exit /b 1
)

node "%~dp0vnoi-print.mjs" "%~dp0links.txt" --merge
echo.
pause
