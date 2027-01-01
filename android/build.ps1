# Builds Olive's Android app without Android Studio. Needs a JDK 17 and the Android SDK (platform 35, build tools 35.0.0).
# -Key: your own signing key. Keep it safe and out of this folder: updates only install over an app signed with the same key.
param([string]$Sdk = $env:ANDROID_HOME, [string]$Jdk = $env:JAVA_HOME, [Parameter(Mandatory)][string]$Key, [Parameter(Mandatory)][string]$PassFile)
$ErrorActionPreference = 'Stop'; $here = $PSScriptRoot; $out = Join-Path $here 'build'; $bt = "$Sdk\build-tools\35.0.0"; $jar = "$Sdk\platforms\android-35\android.jar"; $env:JAVA_HOME = $Jdk; $env:PATH = "$Jdk\bin;$env:PATH"
function Test-Step($name) { if ($LASTEXITCODE) { throw "$name failed" } }
if (Test-Path $out) { Remove-Item $out -Recurse -Force }; New-Item -ItemType Directory -Force "$out\gen", "$out\classes", "$out\dex" | Out-Null
& "$bt\aapt2.exe" compile --dir "$here\res" -o "$out\res.zip"; Test-Step 'compiling pictures and words'
& "$bt\aapt2.exe" link -I $jar --manifest "$here\AndroidManifest.xml" -A "$here\assets" --java "$out\gen" --custom-package app.olive -o "$out\base.apk" "$out\res.zip"; Test-Step 'linking'
$src = Get-ChildItem "$here\src", "$out\gen" -Recurse -Filter *.java | ForEach-Object FullName
& "$Jdk\bin\javac.exe" -encoding UTF-8 -source 11 -target 11 -Xlint:-options -classpath $jar -d "$out\classes" $src; Test-Step 'compiling'
Push-Location "$out\classes"; & "$Jdk\bin\jar.exe" cf "$out\classes.jar" .; Pop-Location; Test-Step 'packing'
& "$bt\d8.bat" --release --min-api 29 --lib $jar --output "$out\dex" "$out\classes.jar"; Test-Step 'making Android code'
Push-Location "$out\dex"; & "$Jdk\bin\jar.exe" uf "$out\base.apk" classes.dex; Pop-Location; Test-Step 'adding code'
& "$bt\zipalign.exe" -f 4 "$out\base.apk" "$out\aligned.apk"; Test-Step 'aligning'
& "$bt\apksigner.bat" sign --ks $Key --ks-pass "file:$PassFile" --out "$out\Olive.apk" "$out\aligned.apk"; Test-Step 'signing'
& "$bt\apksigner.bat" verify --print-certs "$out\Olive.apk"; Test-Step 'checking the signature'
"Built $out\Olive.apk ($([math]::Round((Get-Item "$out\Olive.apk").Length / 1KB)) KB)"