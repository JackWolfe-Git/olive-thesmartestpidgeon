# Stops Olive, and only Olive. Checks first if there's work in progress.
param([switch]$Quiet)
$olive = Join-Path (Split-Path $PSScriptRoot) 'olive'; $shell = New-Object -ComObject WScript.Shell
$data = if ($env:OLIVE_DATA) { $env:OLIVE_DATA } else { "$env:LOCALAPPDATA\OliveApp" }; $port = if ($env:OLIVE_PORT) { $env:OLIVE_PORT } else { try { (Get-Content "$data\settings.json" -Raw | ConvertFrom-Json).port } catch { 8020 } }
function Show-Note($text) { if ($Quiet) { $text } else { [void]$shell.Popup($text, 8, 'Olive', 64) } }
function Find-Olive($file) { Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like "*$olive\$file*" } }
$on = @(Find-Olive 'run.py') + @(Find-Olive 'server.py') | Where-Object { $_ }
if (-not $on) { Show-Note 'Olive is already off.'; exit }
try {
    $h = @{'X-Olive' = '1'}; $r = Invoke-RestMethod "http://127.0.0.1:$port/code" -Method Post -Headers $h -Body '{}' -TimeoutSec 4; $j = Invoke-RestMethod "http://127.0.0.1:$port/jobs" -Method Post -Headers $h -Body '{}' -TimeoutSec 4
    $busy = ($r.request.state -in 'working', 'asking') -or @($j.jobs | Where-Object state -eq 'working').Count
    if ($busy -and -not $Quiet -and $shell.Popup('Olive is in the middle of some work. Stop anyway?', 0, 'Olive', 4 + 32) -ne 6) { exit }
} catch {}
# the keeper goes first, so it can't start Olive again
foreach ($file in 'run.py', 'server.py') { foreach ($p in @(Find-Olive $file)) { & taskkill.exe /PID $p.ProcessId /T /F 2>$null | Out-Null } }
Start-Sleep 1
if (@(Find-Olive 'run.py') + @(Find-Olive 'server.py') | Where-Object { $_ }) { Show-Note "Olive didn't stop. Try again, or restart the PC." } else { Show-Note 'Olive is off.' }
