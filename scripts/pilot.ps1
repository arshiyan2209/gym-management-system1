param([string[]]$Groups=@("MEMBERS","PLANS COACH FINANCE ANALYTICS TEAM PLATFORM","PLANS ATTENDANCE","PLANS QR","PLANS REMINDERS","PLANS COMMUNICATION"))
$ErrorActionPreference="Stop"
$env:GYMOS_LOCAL_AUTH="1"
$env:GYMOS_REUSE_LOCAL="0"
$failed=@()
foreach($group in $Groups){
 foreach($name in "MEMBERS PLANS COACH FINANCE ANALYTICS TEAM PLATFORM ATTENDANCE QR REMINDERS COMMUNICATION".Split(" ")){Set-Item -Path ("Env:GYMOS_TEST_"+$name) -Value "0"}
 foreach($module in $group.Split(" ")){Set-Item -Path ("Env:GYMOS_TEST_"+$module) -Value "1"}
 Write-Output "Testing $group"
 npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
 if($LASTEXITCODE){$failed+=$group}
}
if($failed){throw ("Failed groups "+($failed -join ", "))}
