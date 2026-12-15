[CmdletBinding()]
param([switch]$Once)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$runtimeDirectory = Join-Path $projectRoot 'work/runtime'
New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
$runtimeFile = Join-Path $runtimeDirectory 'lan.json'

function Get-DemoLanUrl {
  $candidates = foreach ($route in Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue) {
    $adapter = Get-NetAdapter -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue
    if (-not $adapter -or -not $adapter.HardwareInterface -or $adapter.Status -ne 'Up') { continue }
    $address = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue |
      Where-Object { $_.AddressState -eq 'Preferred' -and -not $_.SkipAsSource -and $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
      Select-Object -First 1
    if (-not $address) { continue }
    $ipInterface = Get-NetIPInterface -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue
    [pscustomobject]@{
      Address = $address.IPAddress
      Priority = $(if ($adapter.Name -match 'Wi-Fi|Wireless|WLAN' -or $adapter.PhysicalMediaType -match '802\.11') { 0 } else { 1 })
      Metric = [int]$route.RouteMetric + [int]$ipInterface.InterfaceMetric
    }
  }
  $selected = $candidates | Sort-Object Priority,Metric | Select-Object -First 1
  if ($selected) { return "http://$($selected.Address):5180" }
  return $null
}

function Update-DemoLanConfig {
  $baseUrl = Get-DemoLanUrl
  $previous = $null
  try { $previous = Get-Content -LiteralPath $runtimeFile -Raw | ConvertFrom-Json } catch { }
  if (-not $previous -or $previous.baseUrl -ne $baseUrl) {
    $json = @{ baseUrl = $baseUrl; updatedAt = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json -Compress
    $temporaryFile = Join-Path $runtimeDirectory "lan-$PID.tmp"
    [IO.File]::WriteAllText($temporaryFile, $json, [Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $temporaryFile -Destination $runtimeFile -Force
  }
}

if ($Once) { Update-DemoLanConfig; exit 0 }

$mutexName = 'Local\NamThangDemoNetwork-' + ([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($projectRoot))).Replace('/','_').Replace('\','_')
$mutex = [Threading.Mutex]::new($false, $mutexName)
if (-not $mutex.WaitOne(0)) { $mutex.Dispose(); exit 0 }
try {
  Set-Content -LiteralPath (Join-Path $projectRoot 'work/network-worker.pid') -Value $PID
  while ($true) {
    try { Update-DemoLanConfig } catch { }
    Start-Sleep -Seconds 5
  }
} finally {
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
