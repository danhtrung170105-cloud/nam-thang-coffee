<#!
.SYNOPSIS
  Khởi động bản demo local của Năm Tháng Coffee bằng Docker Desktop.

.DESCRIPTION
  Kiểm tra Docker, tạo file .env local từ mẫu nếu chưa có, dựng toàn bộ Compose ở
  chế độ nền và chờ frontend/gateway sẵn sàng. Script không xóa container, volume
  hay dữ liệu demo hiện có.
#>

[CmdletBinding()]
param(
  [switch]$Rebuild
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$composeFile = Join-Path $projectRoot 'docker-compose.microservices.yml'
$projectName = 'nam-thang-coffee-main'
$envFile = Join-Path $projectRoot '.env'
$envExample = Join-Path $projectRoot '.env.example'

& (Join-Path $projectRoot 'install-demo-network.ps1')

function Test-LocalUrl {
  param([string]$Url)
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 400
  } catch {
    return $false
  }
}

Write-Host "`n=== Năm Tháng Coffee · Local demo ===" -ForegroundColor Cyan

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw 'Không tìm thấy Docker. Hãy cài Docker Desktop rồi chạy lại script.'
}

try {
  docker info *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Docker daemon is unavailable.' }
} catch {
  throw 'Docker Desktop chưa chạy. Hãy mở Docker Desktop, chờ trạng thái Running rồi chạy lại script.'
}

if (-not (Test-Path -LiteralPath $envFile)) {
  Copy-Item -LiteralPath $envExample -Destination $envFile
  Write-Host 'Đã tạo .env local từ .env.example.' -ForegroundColor Yellow
  Write-Host 'Bạn có thể bổ sung khóa VNPay/Gemini trong .env nếu cần demo các tính năng đó.' -ForegroundColor DarkYellow
}

# Keep a stable, random service credential across rebuilds; never print it.
$envText = Get-Content -LiteralPath $envFile -Raw
if ($envText -notmatch '(?m)^INTERNAL_API_TOKEN=\S+') {
  $tokenBytes = New-Object byte[] 32
  $tokenGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $tokenGenerator.GetBytes($tokenBytes) } finally { $tokenGenerator.Dispose() }
  $serviceToken = [BitConverter]::ToString($tokenBytes).Replace('-', '').ToLowerInvariant()
  $envText = $envText -replace '(?m)^INTERNAL_API_TOKEN=.*\r?\n?', ''
  Add-Content -LiteralPath $envFile -Value ''
  Set-Content -LiteralPath $envFile -Value ($envText.TrimEnd() + "`nINTERNAL_API_TOKEN=$serviceToken") -Encoding utf8
  Write-Host 'Đã tạo khóa xác thực nội bộ cho các service.' -ForegroundColor DarkGreen
}

Push-Location $projectRoot
try {
  $upArgs = @('compose', '-p', $projectName, '-f', $composeFile, 'up', '-d')
  if ($Rebuild) {
    $upArgs += '--build'
    Write-Host 'Đang build lại và khởi động các service…' -ForegroundColor Yellow
  } else {
    Write-Host 'Đang khởi động các service… (dùng -Rebuild khi cần build lại image)' -ForegroundColor Yellow
  }
  & docker @upArgs
  if ($LASTEXITCODE -ne 0) { throw 'Docker Compose không thể khởi động hệ thống.' }

  Write-Host 'Đang chờ frontend và API Gateway sẵn sàng…' -ForegroundColor Yellow
  $frontendReady = $false
  $gatewayReady = $false
  foreach ($attempt in 1..90) {
    $frontendReady = Test-LocalUrl 'http://localhost:5180'
    $gatewayReady = Test-LocalUrl 'http://localhost:8000/api/tables/available'
    if ($frontendReady -and $gatewayReady) { break }
    Start-Sleep -Seconds 2
  }

  Write-Host "`n--- Trạng thái container ---" -ForegroundColor Cyan
  & docker compose -p $projectName -f $composeFile ps

  Write-Host "`n--- Link demo local ---" -ForegroundColor Cyan
  Write-Host 'Frontend:    http://localhost:5180'
  Write-Host 'API Gateway: http://localhost:8000'
  Write-Host 'Tài khoản:   owner / demo123 (xem TAI_KHOAN_DEMO.md để có đầy đủ vai trò)'

  if ($frontendReady -and $gatewayReady) {
    Write-Host "`nDemo local đã sẵn sàng." -ForegroundColor Green
    Start-Process 'http://localhost:5180'
  } else {
    Write-Host "`nMột số service vẫn đang khởi động. Chờ thêm rồi mở http://localhost:5180." -ForegroundColor Yellow
    Write-Host 'Xem log: docker compose -f docker-compose.microservices.yml logs -f order-service'
  }
} finally {
  Pop-Location
}
