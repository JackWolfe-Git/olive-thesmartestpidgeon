# Starts Olive and says when it's ready. Safe to press twice.
param([switch]$Quiet)
$olive = Join-Path (Split-Path $PSScriptRoot) 'olive'; $python = Join-Path (Split-Path $PSScriptRoot) '.venv\Scripts\pythonw.exe'
$data = if ($env:OLIVE_DATA) { $env:OLIVE_DATA } else { "$env:LOCALAPPDATA\OliveApp" }; $port = if ($env:OLIVE_PORT) { $env:OLIVE_PORT } else { try { (Get-Content "$data\settings.json" -Raw | ConvertFrom-Json).port } catch { 8020 } }
function Show-Note($text, $icon = 64) { if ($Quiet) { $text } else { [void](New-Object -ComObject WScript.Shell).Popup($text, 8, 'Olive', $icon) } }
function Test-Olive { try { (Invoke-WebRequest "http://127.0.0.1:$port/health" -UseBasicParsing -TimeoutSec 2).Content.Length -gt 0 } catch { $false } }
if (Test-Olive) { Show-Note 'Olive is already on.'; exit }
if (-not (Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*$olive\run.py*" })) { Start-Process $python -ArgumentList '-X', 'utf8', "`"$olive\run.py`"" -WorkingDirectory $olive }
for ($i = 0; $i -lt 60; $i++) { if (Test-Olive) { Show-Note "Olive is on.`n`nOpen it on your phone, or at http://127.0.0.1:$port/ here."; exit }; Start-Sleep 2 }
Show-Note "Olive didn't start.`n`nThe reason is in $data\olive.log" 48
