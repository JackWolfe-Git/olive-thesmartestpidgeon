# Sets Olive up on this computer. Safe to run again: it skips what's already done.
# -LocalOnly leaves Tailscale alone, for trying it on this computer first.
param([switch]$LocalOnly, [string]$Name)
$ErrorActionPreference = 'Stop'; $server = Split-Path $PSScriptRoot; $data = if ($env:OLIVE_DATA) { $env:OLIVE_DATA } else { "$env:LOCALAPPDATA\OliveApp" }
function Stop-Setup($why) { Write-Host "`n$why" -ForegroundColor Yellow; exit 1 }
function Find-Program($name, $other) { $c = Get-Command $name -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $c.Source } elseif (Test-Path $other) { $other } }

Write-Host "Setting up Olive. This takes a while the first time.`n"
$claude = Find-Program 'claude.exe' "$env:USERPROFILE\.local\bin\claude.exe"
if (-not $claude) { Stop-Setup "Claude Code isn't installed yet. Get it from https://claude.com/claude-code (use the Windows installer), sign in, then run this again." }
if (-not $env:ANTHROPIC_API_KEY) { & $claude auth status | Out-Null; if ($LASTEXITCODE) { Stop-Setup "Claude Code is installed, but not signed in. Open a terminal, type claude, sign in there with your own account, then run this again." } }
Write-Host '1. Claude Code is ready.'

# the usual places Python installs itself, newest first; the WindowsApps one is only an advert for the shop
$python = @(Get-Command python.exe -All -ErrorAction SilentlyContinue | ForEach-Object Source | Where-Object { $_ -notlike '*WindowsApps*' }) + @(Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue | Sort-Object { [int]($_.Directory.Name -replace '\D') } -Descending | ForEach-Object FullName) | Select-Object -First 1; $good = $false
if ($python) { & $python -c "import sys; sys.exit(sys.version_info < (3, 11))"; $good = $LASTEXITCODE -eq 0 }
if (-not $good) { Stop-Setup 'Olive needs Python 3.11 or newer from https://www.python.org/downloads/. Tick "Add to PATH" when you install it, then run this again.' }
if (-not (Test-Path "$server\.venv\Scripts\python.exe")) { & $python -m venv "$server\.venv"; if ($LASTEXITCODE) { Stop-Setup "Python couldn't make Olive's own space." } }
$py = "$server\.venv\Scripts\python.exe"
& $py -m pip install --quiet --disable-pip-version-check -r "$server\requirements.txt"; if ($LASTEXITCODE) { Stop-Setup "Some parts didn't install. Check the internet connection and run this again." }
Write-Host '2. Python parts are ready.'

& $py -X utf8 "$server\get_models.py"; if ($LASTEXITCODE) { Stop-Setup "The hearing or voices didn't finish downloading. Run this again to carry on." }
Write-Host '3. Hearing and voices are ready.'

New-Item -ItemType Directory -Force $data | Out-Null
if (-not (Test-Path "$data\settings.json")) {
    if (-not $PSBoundParameters.ContainsKey('Name')) { $Name = Read-Host "`nWhat should Olive call you? (press Enter to skip)" }
    $taken = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | ForEach-Object LocalPort); $free = 8020..8039 | Where-Object { $_ -notin $taken } | Select-Object -First 1; if (-not $free) { Stop-Setup 'Something else is using every port Olive tries (8020 to 8039).' }
    $json = [ordered]@{ name = $Name; project = ''; port = $free; read_claude_code_chats = $false } | ConvertTo-Json; [IO.File]::WriteAllText("$data\settings.json", $json)
}
$port = if ($env:OLIVE_PORT) { [int]$env:OLIVE_PORT } else { [int](Get-Content "$data\settings.json" -Raw -Encoding UTF8 | ConvertFrom-Json).port }
& $py -X utf8 "$server\olive\build.py" | Out-Null; if ($LASTEXITCODE) { Stop-Setup "Olive's page couldn't be put together." }
Write-Host '4. Settings and page are ready.'

$address = ''
if (-not $LocalOnly) {
    $ts = Find-Program 'tailscale.exe' 'C:\Program Files\Tailscale\tailscale.exe'
    if (-not $ts) { Stop-Setup "Tailscale isn't installed yet. Get it from https://tailscale.com/download, sign in, then run this again." }
    $me = & $ts status --json | ConvertFrom-Json; if ($me.BackendState -ne 'Running') { Stop-Setup 'Tailscale is installed, but not connected. Sign in to it, then run this again.' }
    # Olive takes a free door, so anything else you share on Tailscale stays as it is. It's never opened to the internet.
    $web = (& $ts serve status --json | ConvertFrom-Json).Web; $used = @{}; if ($web) { foreach ($p in $web.PSObject.Properties) { $used[($p.Name -split ':')[-1]] = $p.Value.Handlers.'/'.Proxy } }
    $door = 8443, 8444, 8445, 8446 | Where-Object { $used["$_"] -eq "http://127.0.0.1:$port" } | Select-Object -First 1
    if (-not $door) { $door = 8443, 8444, 8445, 8446 | Where-Object { -not $used.ContainsKey("$_") } | Select-Object -First 1; if (-not $door) { Stop-Setup 'Tailscale is already sharing other things on every door Olive tries (8443 to 8446).' }; & $ts serve --bg "--https=$door" "http://127.0.0.1:$port"; if ($LASTEXITCODE) { Stop-Setup "Tailscale couldn't share Olive. If it showed a link above, open it, turn on HTTPS, then run this again." } }
    $address = "$($me.Self.DNSName.TrimEnd('.')):$door"; Write-Host '5. The private tunnel is ready.'
}
& "$PSScriptRoot\start-olive.ps1" -Quiet
if ($address) { Write-Host "`nOlive's address, to type into the phone app:`n`n    $address`n" -ForegroundColor Green; Write-Host "On the phone, tap ""ask to join"". Then tap allow in Olive on this computer: http://127.0.0.1:$port/" } else { Write-Host "`nOpen Olive on this computer: http://127.0.0.1:$port/" }