param([switch]$TheoDoiMang)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$runtimeDirectory = Join-Path $PSScriptRoot 'work/runtime'
New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
function Update-QrNetwork {
 $lanAddress = $null
 $routeSocket = $null
 try {
    # UDP Connect selects the active route without sending a packet.
    $routeSocket = New-Object System.Net.Sockets.UdpClient
    $routeSocket.Connect('1.1.1.1', 53)
    $routeAddress = $routeSocket.Client.LocalEndPoint.Address.ToString()
    if ($routeAddress -notmatch '^(127\.|169\.254\.|0\.)') { $lanAddress = $routeAddress }
 } catch {} finally { if ($routeSocket) { $routeSocket.Dispose() } }
foreach ($adapter in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($lanAddress) { break }
    if ($adapter.OperationalStatus -ne 'Up' -or $adapter.NetworkInterfaceType -notin @('Ethernet', 'Wireless80211')) { continue }
    $properties = $adapter.GetIPProperties()
    $gateway = $properties.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and $_.Address.ToString() -ne '0.0.0.0' }
    if (-not $gateway) { continue }
    $candidate = $properties.UnicastAddresses | Where-Object {
        $_.Address.AddressFamily -eq 'InterNetwork' -and $_.Address.ToString() -notmatch '^(127\.|169\.254\.)'
    } | Select-Object -First 1
    if ($candidate) { $lanAddress = $candidate.Address.ToString(); break }
}
$runtimeConfig = @{ baseUrl = $(if ($lanAddress) { "http://${lanAddress}:15180" } else { $null }) } | ConvertTo-Json -Compress
$runtimeFile = Join-Path $runtimeDirectory 'lan.json'
if (-not [IO.File]::Exists($runtimeFile) -or [IO.File]::ReadAllText($runtimeFile) -ne $runtimeConfig) {
    [IO.File]::WriteAllText($runtimeFile, $runtimeConfig, (New-Object Text.UTF8Encoding($false)))
}
return $lanAddress
}
if ($TheoDoiMang) {
    $networkMutex = New-Object System.Threading.Mutex($false, 'Local\NamThangCoffeeQrNetwork')
    $ownsMutex = $false
    try {
        try { $ownsMutex = $networkMutex.WaitOne(0) }
        catch [System.Threading.AbandonedMutexException] { $ownsMutex = $true }
        if (-not $ownsMutex) { return }
        while (Test-Path -LiteralPath $PSScriptRoot) {
            try { Update-QrNetwork | Out-Null } catch {}
            Start-Sleep -Seconds 5
        }
    } finally {
        if ($ownsMutex) { $networkMutex.ReleaseMutex() }
        $networkMutex.Dispose()
    }
    return
}
$lanAddress = Update-QrNetwork
if ($lanAddress) { Write-Host "DIA CHI QR BAN: http://${lanAddress}:15180" }
else { Write-Host 'Chua co dia chi mang LAN. Hay ket noi Wi-Fi va chay lai de tao QR ban.' }
$dockerDesktopExe = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/Docker Desktop.exe'
function Test-DemoDocker {
    try {
        docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
        return $LASTEXITCODE -eq 0
    } catch { return $false }
}
if (-not (Test-DemoDocker)) {
    if (Test-Path -LiteralPath $dockerDesktopExe) {
        Start-Process -FilePath $dockerDesktopExe -WindowStyle Hidden
    }
    Write-Host 'Dang cho Docker Desktop khoi dong...'
    $dockerIsReady = $false
    for ($demoAttempt = 0; $demoAttempt -lt 90; $demoAttempt++) {
        if (Test-DemoDocker) { $dockerIsReady = $true; break }
        Start-Sleep -Seconds 2
    }
    if (-not $dockerIsReady) { throw 'Hay mo Docker Desktop va chay lai file nay.' }
}
docker compose --env-file .env.zip-test -p namthangcoffee -f docker-compose.microservices.yml -f docker-compose.zip-test.yml up -d
if ($LASTEXITCODE -ne 0) { throw 'Khoi dong loi. Doc thong bao Docker o tren.' }
Write-Host 'Dang cho API san sang...'
$apiIsReady = $false
for ($demoAttempt = 0; $demoAttempt -lt 90; $demoAttempt++) {
    try {
        $demoResponse = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:15180/api/payments/warm' -TimeoutSec 5
        $productsResponse = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:15180/api/products?available=true' -TimeoutSec 5
        if ($demoResponse.StatusCode -eq 200 -and $productsResponse.StatusCode -eq 200) { $apiIsReady = $true; break }
    } catch {}
    Start-Sleep -Seconds 2
}
if (-not $apiIsReady) { throw 'API chua san sang. Hay kiem tra docker compose logs.' }
$tunnelIsReady = $false
for ($demoAttempt = 0; $demoAttempt -lt 30; $demoAttempt++) {
    try {
        $ipnResult = Invoke-RestMethod -Uri 'https://subplot-recopy-cure.ngrok-free.dev/api/payments/vnpay/ipn' -Headers @{ 'ngrok-skip-browser-warning' = 'true' } -TimeoutSec 10
        if ($ipnResult.RspCode -eq '97') { $tunnelIsReady = $true; break }
    } catch {}
    Start-Sleep -Seconds 2
}
if (-not $tunnelIsReady) { throw 'Web local da chay nhung ngrok chua ket noi. Kiem tra Internet va docker logs namthangcoffee-ngrok-1.' }
Write-Host 'WEB DEMO: http://localhost:15180'
Write-Host 'WEBSITE DANG KY VNPAY: https://subplot-recopy-cure.ngrok-free.dev'
Write-Host 'IPN: https://subplot-recopy-cure.ngrok-free.dev/api/payments/vnpay/ipn'
Write-Host 'Luu y: thanh toan thanh cong con can merchant sandbox hop le va dung cap TMN/HashSecret.'
Write-Host 'Dang tu dong cap nhat QR khi doi Wi-Fi. Giu cua so nay mo; nhan Ctrl+C de dung.'
while ($true) {
    Start-Sleep -Seconds 5
    try {
        $updatedAddress = Update-QrNetwork
        if ($updatedAddress -ne $lanAddress) {
            $lanAddress = $updatedAddress
            Write-Host "Da cap nhat IP QR: $lanAddress. Hay quet ma moi tren trang Quan ly ban."
        }
    } catch { Write-Host 'Chua doc duoc dia chi mang; se thu lai.' }
}
