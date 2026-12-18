param(
  [string]$Sdk=$env:ANDROID_HOME,
  [string]$Platform,
  [string]$Tools,
  [string]$KeyFile="$env:USERPROFILE\.android\ctc-local.jks"
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(!$Platform){$Platform=Join-Path $Sdk 'platforms\android-35'}
if(!$Tools){$Tools=Join-Path $Sdk 'build-tools\35.0.0'}
$jar=Join-Path $Platform 'android.jar'
function Invoke-BuildStep {
  param([string]$Exe,[string[]]$Parameters)
  & $Exe @Parameters
  if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}
}
$out="build/$([Guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Force "$out/classes","$out/dex","$out/gen" | Out-Null
Invoke-BuildStep "$Tools/aapt2.exe" @('compile','--dir','res','-o',"$out/resources.zip")
Invoke-BuildStep "$Tools/aapt2.exe" @('link','-I',$jar,'--manifest','AndroidManifest.xml','--java',"$out/gen",'-o',"$out/base.apk","$out/resources.zip")
$sources=@(Get-ChildItem src,"$out/gen" -Recurse -Filter '*.java' | Select-Object -ExpandProperty FullName)
Invoke-BuildStep 'javac' (@('-encoding','UTF-8','-source','8','-target','8','-bootclasspath',"$jar;$Tools/core-lambda-stubs.jar",'-d',"$out/classes")+$sources)
Invoke-BuildStep 'jar' @('cf',"$out/app.jar",'-C',"$out/classes",'.')
Invoke-BuildStep 'java' @('-cp',"$Tools/lib/d8.jar",'com.android.tools.r8.D8','--min-api','26','--lib',$jar,'--output',"$out/dex","$out/app.jar")
Invoke-BuildStep 'jar' @('uf',"$out/base.apk",'-C',"$out/dex",'classes.dex')
Invoke-BuildStep "$Tools/zipalign.exe" @('-p','4',"$out/base.apk","$out/aligned.apk")
if(!(Test-Path $KeyFile)){
  New-Item -ItemType Directory -Force (Split-Path $KeyFile) | Out-Null
  Invoke-BuildStep 'keytool' @('-genkeypair','-keystore',$KeyFile,'-storepass','android','-keypass','android','-alias','ctcdebug','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=Crash to Care Local Test')
}
Invoke-BuildStep 'java' @('-jar',"$Tools/lib/apksigner.jar",'sign','--ks',$KeyFile,'--ks-pass','pass:android','--out',"$out/Crash-to-Care.apk","$out/aligned.apk")
Invoke-BuildStep 'java' @('-jar',"$Tools/lib/apksigner.jar",'verify','--verbose',"$out/Crash-to-Care.apk")
Copy-Item "$out/Crash-to-Care.apk" build/Crash-to-Care.apk -Force
Write-Output 'Built build/Crash-to-Care.apk (local test signature only)'
