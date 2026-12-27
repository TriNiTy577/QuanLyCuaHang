<#
.SYNOPSIS
  Triển khai Hệ thống Quản lý Cửa hàng Tạp hóa lên XAMPP (C:\xampp\htdocs\taphoa).
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\deploy-xampp.ps1
#>

param(
    [string]$XamppRoot = "C:\xampp",
    [string]$AppFolder = "taphoa",
    [switch]$FreshDb
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$TargetDir = Join-Path $XamppRoot "htdocs\$AppFolder"
$PhpExe = Join-Path $XamppRoot "php\php.exe"

Write-Host "=== Triển khai Tạp Hóa POS lên XAMPP ===" -ForegroundColor Cyan

# 1. Build frontend nếu chưa build
$DistDir = Join-Path $ProjectRoot "frontend\dist"
if (-not (Test-Path (Join-Path $DistDir "index.html"))) {
    Write-Host "[1/4] Đang build Frontend (Vite)..." -ForegroundColor Yellow
    Push-Location (Join-Path $ProjectRoot "frontend")
    if (-not (Test-Path 'node_modules')) {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'npm ci failed' }
    }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'npm run build failed' }
    Pop-Location
} else {
    Write-Host "[1/4] Frontend dist đã sẵn sàng." -ForegroundColor Green
}

# 2. Sao chép mã nguồn sang C:\xampp\htdocs\taphoa
Write-Host "[2/4] Đang đồng bộ tệp sang $TargetDir ..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

# Copy frontend dist vào root của /taphoa
Copy-Item -Path "$DistDir\*" -Destination $TargetDir -Recurse -Force

# Copy backend, database, sample-data, payment-simulator
foreach ($dir in @("backend", "database", "sample-data", "payment-simulator")) {
    $src = Join-Path $ProjectRoot $dir
    $dst = Join-Path $TargetDir $dir
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    Copy-Item -Path "$src\*" -Destination $dst -Recurse -Force
}

# Tạo .env nếu chưa có
$TargetEnv = Join-Path $TargetDir ".env"
if (-not (Test-Path $TargetEnv)) {
    Copy-Item -Path (Join-Path $ProjectRoot ".env.example") -Destination $TargetEnv
}

# Tạo thư mục lưu tạm CSV preview
New-Item -ItemType Directory -Force -Path (Join-Path $TargetDir "backend\storage\imports") | Out-Null

# 3. Tạo .htaccess thống nhất cho Apache (định tuyến /api/v1 và SPA React)
Write-Host "[3/4] Đang cấu hình Apache .htaccess ..." -ForegroundColor Yellow
$Htaccess = @"
Options -Indexes
RewriteEngine On
RewriteRule ^(?:backend/(?:src|tests|storage)|database|sample-data|docs)(?:/|$) - [F,L,NC]
<FilesMatch "(?i)^(?:\..*|.*\.(?:sql|md|log|ini|bak|ps1))$">
    Require all denied
</FilesMatch>

# Chuyển mọi yêu cầu /api/v1/* vào PHP Front Controller
RewriteRule ^api/v1(/.*)?$ backend/public/index.php [QSA,L]

# Cho phép truy cập trực tiếp dịch vụ giả lập thanh toán (Sprint 3)
RewriteRule ^payment-simulator/?$ payment-simulator/index.php [QSA,L]

# Phục vụ trực tiếp tệp tĩnh nếu tồn tại
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]

# Các đường dẫn SPA còn lại trả về index.html
RewriteRule ^ index.html [L]
"@
Set-Content -Path (Join-Path $TargetDir ".htaccess") -Value $Htaccess -Encoding ASCII

# 4. Chạy migration và nạp dữ liệu demo
Write-Host "[4/4] Đang chạy migration & seed demo vào MariaDB..." -ForegroundColor Yellow
$migrateArgs = @((Join-Path $TargetDir "database\migrate.php"))
if ($FreshDb) { $migrateArgs += "--fresh" }
& $PhpExe @migrateArgs
if ($LASTEXITCODE -ne 0) { throw "Migration failed" }
& $PhpExe (Join-Path $TargetDir "database\seed_demo.php")
if ($LASTEXITCODE -ne 0) { throw "Seed failed" }

Write-Host ""
Write-Host "=== HOÀN TẤT TRIỂN KHAI ===" -ForegroundColor Green
Write-Host "Hãy đảm bảo Apache và MySQL đang bật trong XAMPP Control Panel."
Write-Host "Truy cập hệ thống tại: http://localhost/$AppFolder" -ForegroundColor Cyan
