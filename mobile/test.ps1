$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force build/tests | Out-Null
javac -encoding UTF-8 -d build/tests src/RideScreen.java src/FieldReport.java src/Detector.java src/Simulation.java tests/SimulationTest.java src/Countdown.java src/Practice.java tests/RideTest.java tests/TraceReplay.java tests/TraceReplayTest.java
if($LASTEXITCODE){throw 'compile failed'}
java -cp build/tests in.crashtocare.ride.RideTest
if($LASTEXITCODE){throw 'checks failed'}
java -cp build/tests in.crashtocare.ride.TraceReplayTest
if($LASTEXITCODE){throw 'replay failed'}
node tests/parity.js
if($LASTEXITCODE){throw 'simulation parity failed'}
node tests/integration.js
if($LASTEXITCODE){throw 'integration failed'}
