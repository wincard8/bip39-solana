# Builds the offline BIP39 Wallet APK without Gradle.
# Requirements: JDK 17+, Android SDK platform-29 + build-tools 34, Python (for zip step).
param(
    [string]$Sdk = "$env:USERPROFILE\.android-sdk",
    [string]$Keystore = "$PSScriptRoot\keystore\bip39-release.jks",
    [string]$StorePassFile = "$PSScriptRoot\keystore\password.txt"
)
$ErrorActionPreference = 'Stop'
$proj = $PSScriptRoot
$build = Join-Path $proj 'build'
$pkg = 'com.wincard8.bip39solana'
$bt = Join-Path $Sdk 'build-tools\34.0.0'
$platform = Join-Path $Sdk 'platforms\android-29\android.jar'

if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$build\gen", "$build\classes", "$build\dex" | Out-Null

# compose the bundled page: compiled standalone page + mobile QR touch shim
python (Join-Path $proj 'patch-asset.py')
if ($LASTEXITCODE -ne 0) { throw 'patch-asset.py failed' }

Write-Host '[1/7] aapt2 compile'
& "$bt\aapt2.exe" compile --dir "$proj\res" -o "$build\res.zip"

Write-Host '[2/7] aapt2 link'
& "$bt\aapt2.exe" link -o "$build\app-unsigned.apk" --manifest "$proj\AndroidManifest.xml" -I $platform -R "$build\res.zip" --java "$build\gen" -A "$proj\assets" --auto-add-overlay

Write-Host '[3/7] javac'
$sources = @("$proj\src\$($pkg.Replace('.','\'))\MainActivity.java", "$build\gen\$($pkg.Replace('.','\'))\R.java")
& javac --release 8 -encoding UTF-8 -classpath $platform -d "$build\classes" @sources

Write-Host '[4/7] d8'
$classes = Get-ChildItem "$build\classes" -Recurse -Filter *.class | ForEach-Object { $_.FullName }
& "$bt\d8.bat" --release --lib $platform --min-api 29 --output "$build\dex" @classes

Write-Host '[5/7] add classes.dex'
@'
import zipfile, shutil, sys
src, dst, dex = sys.argv[1], sys.argv[2], sys.argv[3]
shutil.copyfile(src, dst)
with zipfile.ZipFile(dst, "a", zipfile.ZIP_DEFLATED) as z:
    z.write(dex, "classes.dex")
'@ | Set-Content "$build\add-dex.py" -Encoding utf8
python "$build\add-dex.py" "$build\app-unsigned.apk" "$build\app-with-dex.apk" "$build\dex\classes.dex"

Write-Host '[6/7] zipalign'
& "$bt\zipalign.exe" -f -p 4 "$build\app-with-dex.apk" "$build\app-aligned.apk"

if (-not (Test-Path $Keystore)) {
    Write-Host '[7/7] generate signing key (first build)'
    New-Item -ItemType Directory -Force -Path (Split-Path $Keystore) | Out-Null
    if (-not (Test-Path $StorePassFile)) {
        $bytes = New-Object byte[] 18
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        [Convert]::ToBase64String($bytes) | Set-Content $StorePassFile -NoNewline -Encoding ascii
    }
    $pass = (Get-Content $StorePassFile -Raw).Trim()
    $keytool = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\keytool.exe' } else { 'keytool' }
    $ErrorActionPreference = 'Continue'
    & $keytool -genkeypair -v -keystore $Keystore -alias bip39 -keyalg RSA -keysize 2048 -validity 10000 -storepass $pass -keypass $pass -dname 'CN=BIP39 Wallet, OU=Personal, O=wincard8, C=CN' 2>&1 | Select-Object -Last 3
    $ErrorActionPreference = 'Stop'
}
Write-Host '[7/7] apksigner sign'
$pass = (Get-Content $StorePassFile -Raw).Trim()
$out = Join-Path $proj '..\..\bip39-wallet-1.0.0.apk'
$ErrorActionPreference = 'Continue'
& "$bt\apksigner.bat" sign --ks $Keystore --ks-key-alias bip39 --ks-pass "pass:$pass" --key-pass "pass:$pass" --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out $out "$build\app-aligned.apk"

$ErrorActionPreference = 'Stop'
Write-Host 'DONE' $out
