@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

echo ============================================================
echo   CAI DAT HE THONG QUAN LY CUA HANG TAP HOA (XAMPP)
echo ============================================================
echo.

set "XAMPP_DIR="
if exist "C:\xampp\php\php.exe" set "XAMPP_DIR=C:\xampp"
if not defined XAMPP_DIR if exist "D:\xampp\php\php.exe" set "XAMPP_DIR=D:\xampp"

if not defined XAMPP_DIR (
    set /p "XAMPP_DIR=Nhap thu muc cai dat XAMPP (vi du C:\xampp): "
)

if not exist "%XAMPP_DIR%\php\php.exe" (
    echo [LOI] Khong tim thay php.exe tai "%XAMPP_DIR%\php\php.exe".
    echo Vui long cai dat XAMPP truoc roi chay lai file nay.
    pause
    exit /b 1
)

set "PHP_EXE=%XAMPP_DIR%\php\php.exe"
set "TARGET_DIR=%XAMPP_DIR%\htdocs\taphoa"
set "SCRIPT_DIR=%~dp0"

echo [1/4] Kiem tra thu muc nguon va sao chep sang %TARGET_DIR% ...
if exist "%SCRIPT_DIR%taphoa\index.html" (
    set "SRC_DIR=%SCRIPT_DIR%taphoa"
) else if exist "%SCRIPT_DIR%index.html" (
    set "SRC_DIR=%SCRIPT_DIR%"
) else (
    echo [LOI] Khong tim thay thu muc ung dung taphoa!
    pause
    exit /b 1
)

if /I not "%SRC_DIR%\"=="%TARGET_DIR%\" (
    if /I not "%SRC_DIR%"=="%TARGET_DIR%" (
        if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"
        xcopy "%SRC_DIR%\*" "%TARGET_DIR%\" /E /I /Y /Q >nul
        if errorlevel 1 (
            echo [LOI] Khong the sao chep tep sang %TARGET_DIR%. Hay thu chay voi quyen Administrator.
            pause
            exit /b 1
        )
    )
)

if not exist "%TARGET_DIR%\.env" (
    copy "%TARGET_DIR%\.env.example" "%TARGET_DIR%\.env" >nul
)
if not exist "%TARGET_DIR%\backend\storage\imports" (
    mkdir "%TARGET_DIR%\backend\storage\imports"
)

echo [2/4] Khoi tao CSDL MariaDB (taphoa_pos) ...
echo     (Luu y: Hay dam bao MySQL va Apache da duoc Start trong XAMPP Control Panel)
"%PHP_EXE%" "%TARGET_DIR%\database\migrate.php" --fresh
if errorlevel 1 (
    echo.
    echo [LOI] Khong ket noi duoc MySQL!
    echo Hay mo XAMPP Control Panel, bam START cho MySQL va Apache, sau do chay lai CAI_DAT.bat.
    pause
    exit /b 1
)

echo [3/4] Nap du lieu mau cho demo ...
"%PHP_EXE%" "%TARGET_DIR%\database\seed_demo.php"
if errorlevel 1 (
    echo [LOI] Nap du lieu mau that bai.
    pause
    exit /b 1
)

echo [4/4] Hoan tat!
echo.
echo ============================================================
echo   CAI DAT THANH CONG!
echo   Dia chi truy cap: http://localhost/taphoa
echo.
echo   Tai khoan demo:
echo     - Chu cua hang  : owner     / Owner@123
echo     - Thu ngan      : cashier   / Cashier@123
echo     - Nhan vien kho : warehouse / Warehouse@123
echo     - Da vai tro    : multi     / Multi@123
echo ============================================================
echo.
start "" "http://localhost/taphoa"
pause
