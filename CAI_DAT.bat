@echo off
chcp 65001 >nul
echo ============================================================
echo   CAI DAT HE THONG QUAN LY CUA HANG TAP HOA - SPRINT 1-5
echo ============================================================
echo.

powershell -ExecutionPolicy Bypass -File "%~dp0deploy-xampp.ps1" -FreshDb
if errorlevel 1 (
    echo.
    echo [LOI] Cai dat chua thanh cong. Hay kiem tra lai cac thong bao o tren:
    echo   1. Da bat Apache va MySQL trong XAMPP Control Panel chua?
    echo   2. Da cai Node.js 18+ chua?
    pause
    exit /b 1
)

echo.
echo Dang mo trinh duyet tai http://localhost/taphoa ...
start "" "http://localhost/taphoa"
pause
