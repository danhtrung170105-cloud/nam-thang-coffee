[CmdletBinding()]
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$workerScript = Join-Path $projectRoot 'watch-demo-network.ps1'
$workerPidFile = Join-Path $projectRoot 'work/network-worker.pid'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runName = 'NamThangDemoNetwork'

if ($Uninstall) {
  Remove-ItemProperty -LiteralPath $runKey -Name $runName -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $workerPidFile) {
    $workerProcessId = [int](Get-Content -LiteralPath $workerPidFile)
    $workerProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $workerProcessId" -ErrorAction SilentlyContinue
    if ($workerProcess -and $workerProcess.CommandLine -like "*$workerScript*") {
      Stop-Process -Id $workerProcessId
    }
  }
  Write-Host 'Da tat tu nhan IP cho demo.'
  exit 0
}

& $workerScript -Once
$powershellExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$workerArguments = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File `"$workerScript`""
New-Item -Path $runKey -Force | Out-Null
New-ItemProperty -LiteralPath $runKey -Name $runName -Value "`"$powershellExe`" $workerArguments" -PropertyType String -Force | Out-Null
Start-Process -FilePath $powershellExe -ArgumentList $workerArguments -WindowStyle Hidden
Write-Host 'Da bat tu nhan IP. Lan sau chi can bat Docker va mo trang Quan ly ban.'
