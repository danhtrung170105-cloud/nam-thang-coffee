[CmdletBinding()]
param([string]$OutputDirectory)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $OutputDirectory) {
  $OutputDirectory = Join-Path (Split-Path -Parent $projectRoot) 'DACN_MaNguon_Nop_GiaoVien'
}
$submissionRoot = [IO.Path]::GetFullPath($OutputDirectory)
if ($submissionRoot -eq $projectRoot -or $submissionRoot.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar)) {
  throw 'Chon thu muc nop ben ngoai thu muc du an.'
}
if ((Test-Path -LiteralPath $submissionRoot) -or (Test-Path -LiteralPath "$submissionRoot.zip")) {
  throw 'Thu muc/ZIP da ton tai. Dung -OutputDirectory de tao mot ban moi.'
}
New-Item -ItemType Directory -Path $submissionRoot | Out-Null
$sourceDirectories = @('.github', 'frontend', 'gateway', 'infra', 'services')
foreach ($directory in $sourceDirectories) {
  $sourceRoot = Join-Path $projectRoot $directory
  foreach ($file in Get-ChildItem -LiteralPath $sourceRoot -Recurse -File -Force) {
    $relative = $file.FullName.Substring($projectRoot.Length + 1)
    if ($relative -match '(^|[\\/])(node_modules|target|dist|\.git)([\\/]|$)') { continue }
    if ($file.Name -match '^\.env($|\.)' -and $file.Name -ne '.env.example') { continue }
    if ($file.Extension -eq '.log') { continue }
    if ($relative -eq 'infra\k8s\01-secrets.yaml' -or $file.Name -eq '01-secrets.yaml') { continue }
    $destination = Join-Path $submissionRoot $relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $destination
  }
}
foreach ($name in @('README.md','TAI_KHOAN_DEMO.md','.env.example','.gitignore','docker-compose.microservices.yml','docker-compose.e2e-local.yml','start-demo-local.ps1','install-demo-network.ps1','watch-demo-network.ps1','e2e-local-check.ps1','prepare-submission.ps1')) {
  $sourceFile = Join-Path $projectRoot $name
  if (Test-Path -LiteralPath $sourceFile) { Copy-Item -LiteralPath $sourceFile -Destination (Join-Path $submissionRoot $name) }
}
$qaTarget = Join-Path $submissionRoot 'qa'
New-Item -ItemType Directory -Path $qaTarget | Out-Null
foreach ($name in @('README.txt','regression-fixes.mjs','fix-regression-results.json','BAO_CAO_GIAO_DIEN_VA_DONG_BO.md','order-unit-results.txt','social-login-results.txt','qr-network.test.mjs','ambient-controller.test.mjs','ambient-controller-results.txt','staff-order-recipe.mjs','staff-order-recipe-results.json')) {
  $sourceFile = Join-Path (Join-Path $projectRoot 'qa') $name
  if (Test-Path -LiteralPath $sourceFile) { Copy-Item -LiteralPath $sourceFile -Destination (Join-Path $qaTarget $name) }
}
Compress-Archive -Path (Join-Path $submissionRoot '*') -DestinationPath "$submissionRoot.zip"
Write-Host "Ma nguon nop: $submissionRoot"
Write-Host "ZIP: $submissionRoot.zip"
Write-Host 'Khong kem .env that, du lieu Docker, ban sao SQL, node_modules hay target/dist.'
Write-Host 'Tai lieu Word/so do goc van nam trong du an, nop rieng theo yeu cau cua giao vien.'
