param()
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$bundlePath = Join-Path $repoRoot '.bk6-test-build\multistage-c2-stress.mjs'
if (-not (Test-Path -LiteralPath $bundlePath -PathType Leaf)) {
    throw 'Build the committed BK6-C.2 stress bundle before running this bounded benchmark.'
}
$nodePath = (Get-Command node -ErrorAction Stop).Source
$logRoot = Join-Path $repoRoot '.bk6-test-build'
$stdoutPath = Join-Path $logRoot 'bk6-c2-stress.stdout.log'
$stderrPath = Join-Path $logRoot 'bk6-c2-stress.stderr.log'
$argumentLine = '"' + $bundlePath + '" --offline-only --realistic-distance-stress'
$timer = [Diagnostics.Stopwatch]::StartNew()
$process = Start-Process -FilePath $nodePath -ArgumentList $argumentLine -WorkingDirectory $repoRoot `
    -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
$peakRssBytes = 0L
$limitRssBytes = 4L * 1024L * 1024L * 1024L
$limitSeconds = 15 * 60
$stopReason = $null
while (-not $process.HasExited) {
    try {
        $sample = Get-Process -Id $process.Id -ErrorAction Stop
        if ($sample.WorkingSet64 -gt $peakRssBytes) { $peakRssBytes = [long]$sample.WorkingSet64 }
        if ($peakRssBytes -ge $limitRssBytes) { $stopReason = 'sampled RSS reached 4 GiB'; break }
    } catch { if ($process.HasExited) { break } }
    if ($timer.Elapsed.TotalSeconds -ge $limitSeconds) { $stopReason = '15 minute execution budget reached'; break }
    Start-Sleep -Milliseconds 500
    $process.Refresh()
}
if ($stopReason) {
    try { if (-not $process.HasExited) { $process.Kill(); $process.WaitForExit() } } catch { }
} else { $process.WaitForExit() }
$process.Refresh()
$childExitCode = if ($process.HasExited -and $null -ne $process.ExitCode) { [string]$process.ExitCode } else { 'not-reported-by-node-launcher' }
$timer.Stop()
$stdoutText = if (Test-Path -LiteralPath $stdoutPath) { Get-Content -LiteralPath $stdoutPath -Raw } else { '' }
$stderrText = if (Test-Path -LiteralPath $stderrPath) { Get-Content -LiteralPath $stderrPath -Raw } else { '' }
if ($stdoutText) { $stdoutText.TrimEnd() -split "`r?`n" | ForEach-Object { Write-Output $_ } }
if ($stderrText) { $stderrText.TrimEnd() -split "`r?`n" | ForEach-Object { [Console]::Error.WriteLine($_) } }
$exitCode = if ($stopReason) { 124 } elseif ($stdoutText -match '(?m)^PASS BK6-C\.2 400km deterministic three-stage synthetic competition; actualOtlStage1=\d+; actualOtlAllStages=\d+; audited=3/3 with mandatory physical replay per stage\s*$' -and -not $stderrText) { 0 } else { 1 }
Write-Output ('BK6_C2_STRESS_EXIT=' + $exitCode)
Write-Output ('BK6_C2_STRESS_CHILD_EXIT=' + $childExitCode)
Write-Output ('BK6_C2_STRESS_ELAPSED_SECONDS=' + [Math]::Round($timer.Elapsed.TotalSeconds, 1))
Write-Output ('BK6_C2_STRESS_PEAK_SAMPLED_RSS_MIB=' + [Math]::Round($peakRssBytes / 1MB, 1))
if ($stopReason) { Write-Output ('BK6_C2_STRESS_STOP_REASON=' + $stopReason) }
if ($stopReason) { exit 124 }
exit $exitCode
