# OceanFinder launcher (Windows), run by "START (Windows).bat".
# Gets a private Node.js, Claude Code and Git if missing, then hands over to launch.js.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$NodeVersion = 'v22.14.0'
$Home2 = Join-Path $env:USERPROFILE '.oceanfinder'
$AppSrc = Split-Path -Parent $PSScriptRoot
$App = Join-Path $Home2 'app'
$NodeDir = Join-Path $Home2 "node-$NodeVersion"
New-Item -ItemType Directory -Force -Path $Home2 | Out-Null
function Say($m) { Write-Host "  $m" }
function Fail($m) { Write-Host "  X $m" -ForegroundColor Red; Read-Host '  Press Enter to close'; exit 1 }
Write-Host "`n  OCEANFINDER - your AI KDP research team`n" -ForegroundColor Cyan

try {
  # 1) private Node.js
  if (-not (Test-Path (Join-Path $NodeDir 'node.exe'))) {
    Say 'Downloading the runtime (one time, ~30 MB)...'
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
    $zip = Join-Path $Home2 'node.zip'
    Invoke-WebRequest "https://nodejs.org/dist/$NodeVersion/node-$NodeVersion-win-$arch.zip" -OutFile $zip
    Expand-Archive $zip -DestinationPath $Home2 -Force
    Rename-Item (Join-Path $Home2 "node-$NodeVersion-win-$arch") $NodeDir
    Remove-Item $zip
  }
  $env:PATH = "$NodeDir;$env:USERPROFILE\.local\bin;$env:PATH"

  # 2) Git (Claude Code on Windows needs it) and Claude Code
  $gitBash = @("$env:ProgramFiles\Git\bin\bash.exe", "${env:ProgramFiles(x86)}\Git\bin\bash.exe", "$env:LOCALAPPDATA\Programs\Git\bin\bash.exe") | Where-Object { $_ -and (Test-Path $_) }
  if (-not $gitBash -and -not (Get-Command git -ErrorAction SilentlyContinue)) {
    Say 'Installing Git (Claude needs it). Windows may ask for permission: click Yes.'
    try { winget install --id Git.Git -e --source winget --silent --accept-package-agreements --accept-source-agreements | Out-Null } catch {}
    $gitBash = @("$env:ProgramFiles\Git\bin\bash.exe", "$env:LOCALAPPDATA\Programs\Git\bin\bash.exe") | Where-Object { Test-Path $_ }
    if (-not $gitBash) { Start-Process 'https://git-scm.com/download/win'; Fail 'Please install Git for Windows (the page just opened: Next, Next... Install), then double-click START again.' }
  }
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    Say 'Installing Claude Code (official installer)...'
    Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
    $env:PATH = "$env:USERPROFILE\.local\bin;$env:PATH"
    if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { Fail 'Claude Code could not be installed. Check your internet and try again.' }
  }
  # make the new PATH permanent for the Claude window
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if ($userPath -notlike "*$NodeDir*") { [Environment]::SetEnvironmentVariable('Path', "$NodeDir;$env:USERPROFILE\.local\bin;$userPath", 'User') }

  # 3) copy the app to a fixed place (keeps installed packages)
  if ((Resolve-Path $AppSrc).Path.TrimEnd('\') -ine $App) {
    New-Item -ItemType Directory -Force -Path $App | Out-Null
    Get-ChildItem -Force $AppSrc | Where-Object { $_.Name -ne '.git' } | ForEach-Object {
      $dest = Join-Path $App $_.Name
      if ($_.Name -eq 'engine') { robocopy $_.FullName $dest /E /XD node_modules /NFL /NDL /NJH /NJS /NP | Out-Null }
      else { if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }; Copy-Item $_.FullName $dest -Recurse -Force }
    }
  }

  # 4) desktop shortcut to start again later
  try {
    $wsh = New-Object -ComObject WScript.Shell
    $lnk = $wsh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'OceanFinder.lnk'))
    $lnk.TargetPath = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $lnk.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $App 'bin\start.ps1') + '"'
    $lnk.WorkingDirectory = $App; $lnk.Description = 'OceanFinder - AI KDP research team'; $lnk.Save()
  } catch {}

  & (Join-Path $NodeDir 'node.exe') (Join-Path $App 'bin\launch.js')
  if ($LASTEXITCODE) { Fail 'Setup stopped. See the line above.' }
  Start-Sleep -Seconds 4
} catch { Fail $_.Exception.Message }
