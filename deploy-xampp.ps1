<#
.SYNOPSIS
  Triển khai Hệ thống Quản lý Cửa hàng Tạp hóa lên XAMPP (C:\xampp\htdocs\taphoa hoặc D:\xampp\htdocs\taphoa).
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\deploy-xampp.ps1 -FreshDb
#>

param(
    [string]$XamppRoot = "",
    [string]$AppFolder = "taphoa",
    [switch]$FreshDb
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $XamppRoot) {
    if (Test-Path "C:\xampp\php\php.exe") { $XamppRoot = "C:\xampp" }
    elseif (Test-Path "D:\xampp\php\php.exe") { $XamppRoot = "D:\xampp" }
    else { $XamppRoot = "C:\xampp" }
}

$TargetDir = Join-Path $XamppRoot "htdocs\$AppFolder"
$PhpExe = Join-Path $XamppRoot "php\php.exe"

if (-not (Test-Path $PhpExe)) {
    throw "Không tìm thấy php.exe tại '$PhpExe'. Hãy cài XAMPP hoặc truyền -XamppRoot 'D:\xampp'."
}

Write-Host "=== Triển khai Tạp Hóa POS lên XAMPP ($TargetDir) ===" -ForegroundColor Cyan

# 1. Cài dependencies & build Frontend nếu chưa có dist
$FrontendDir = Join-Path $ProjectRoot "frontend"
$DistDir = Join-Path $FrontendDir "dist"

if (-not (Test-Path (Join-Path $DistDir "index.html"))) {
    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmd) {
        throw "Chưa có Node.js / npm. Hãy cài Node.js 18+ rồi chạy lại (khi clone từ Git cần Node.js để build Frontend)."
    }

    Push-Location $FrontendDir
    try {
        if (-not (Test-Path (Join-Path $FrontendDir "node_modules\.bin\vite.cmd"))) {
            Write-Host "[1/4] Đang cài đặt thư viện Node.js (npm install)..." -ForegroundColor Yellow
            & npm.cmd install
            if ($LASTEXITCODE -ne 0) { throw "npm install thất bại (mã $LASTEXITCODE)." }
        }
        Write-Host "[1/4] Đang build Frontend (Vite)..." -ForegroundColor Yellow
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build thất bại (mã $LASTEXITCODE)." }
    } finally {
        Pop-Location
    }
} else {
    Write-Host "[1/4] Frontend dist đã sẵn sàng." -ForegroundColor Green
}

# 2. Sao chép mã nguồn sang htdocs\taphoa
Write-Host "[2/4] Đang đồng bộ tệp sang $TargetDir ..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

# Xóa assets cũ để tránh dư file JS/CSS từ lần build trước
$TargetAssets = Join-Path $TargetDir "assets"
if (Test-Path $TargetAssets) {
    Remove-Item -Path $TargetAssets -Recurse -Force
}

# Copy frontend dist vào root của /taphoa
Copy-Item -Path "$DistDir\*" -Destination $TargetDir -Recurse -Force

# Copy backend, database, sample-data, payment-simulator
foreach ($dir in @("backend", "database", "sample-data", "payment-simulator")) {
    $src = Join-Path $ProjectRoot $dir
    $dst = Join-Path $TargetDir $dir
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    Copy-Item -Path "$src\*" -Destination $dst -Recurse -Force
}

# Tạo hoặc bổ sung .env cho cả ProjectRoot (để chạy test) và TargetDir (để Apache chạy)
foreach ($envPath in @((Join-Path $ProjectRoot ".env"), (Join-Path $TargetDir ".env"))) {
    if (-not (Test-Path $envPath)) {
        Copy-Item -Path (Join-Path $ProjectRoot ".env.example") -Destination $envPath
    } else {
        $envText = Get-Content -Path $envPath -Raw -Encoding UTF8
        if ($envText -notmatch "WEBHOOK_SECRET=") {
            Add-Content -Path $envPath -Value "`nWEBHOOK_SECRET=taphoa_webhook_secret_demo_2026`nQR_EXPIRE_MINUTES=5`nQR_BANK_BIN=970436`nQR_BANK_ACCOUNT=0123456789`nQR_ACCOUNT_NAME=CUA HANG TAP HOA" -Encoding UTF8
        }
    }
}

# Tạo thư mục lưu tạm CSV preview & backend cache
New-Item -ItemType Directory -Force -Path (Join-Path $TargetDir "backend\storage\imports") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $TargetDir "backend\storage\cache") | Out-Null

# 3. Tạo .htaccess thống nhất cho Apache (bảo mật, cache tĩnh và định tuyến /api/v1 + SPA)
Write-Host "[3/4] Đang cấu hình Apache .htaccess (bảo mật & HTTP cache)..." -ForegroundColor Yellow
$Htaccess = @"
RewriteEngine On

# Chặn truy cập trực tiếp qua HTTP vào mã nguồn PHP nội bộ, cache, storage, test, CSDL và tài liệu
RewriteRule ^(backend/(src|storage|tests)|database|docs|sample-data)/ - [F,L]

<FilesMatch "(^\.env|\.ps1$|\.bat$|\.md$)">
    Require all denied
</FilesMatch>

# Bảo mật & HTTP Caching Headers
<IfModule mod_headers.c>
    Header set X-Content-Type-Options "nosniff"
    Header set X-Frame-Options "SAMEORIGIN"
    Header set Referrer-Policy "strict-origin-when-cross-origin"
    Header set Permissions-Policy "camera=(self), microphone=()"

    # Cache dài hạn 1 năm cho JS/CSS đã hash của Vite (assets/*)
    <FilesMatch "\.(js|css|svg|png|jpg|jpeg|webp|woff2?)$">
        Header set Cache-Control "public, max-age=31536000, immutable"
    </FilesMatch>

    # Không cache index.html để luôn nhận bản build mới nhất
    <FilesMatch "^index\.html$">
        Header set Cache-Control "no-cache, no-store, must-revalidate"
    </FilesMatch>
</IfModule>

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
if ($LASTEXITCODE -ne 0) {
    throw "Migration thất bại. Hãy chắc chắn đã bấm Start cho MySQL và Apache trong XAMPP Control Panel."
}

& $PhpExe (Join-Path $TargetDir "database\seed_demo.php")
if ($LASTEXITCODE -ne 0) {
    throw "Nạp dữ liệu demo thất bại."
}

Write-Host ""
Write-Host "=== HOÀN TẤT TRIỂN KHAI ===" -ForegroundColor Green
Write-Host "Hãy đảm bảo Apache và MySQL đang bật trong XAMPP Control Panel."
Write-Host "Truy cập hệ thống tại: http://localhost/$AppFolder" -ForegroundColor Cyan
Write-Host "Cổng giả lập QR Webhook: http://localhost/$AppFolder/payment-simulator/" -ForegroundColor Cyan
