[CmdletBinding()]
param(
    [switch]$Baseline,
    [switch]$PrepareGrandTour,
    [switch]$GrandTour,
    [switch]$MonitorSelfTest
)
$ErrorActionPreference = 'Stop'
$selected = 0
foreach ($mode in @($Baseline.IsPresent, $PrepareGrandTour.IsPresent, $GrandTour.IsPresent, $MonitorSelfTest.IsPresent)) { if ($mode) { $selected++ } }
if ($selected -gt 1) { throw 'Choose only one BK6 run mode.' }
$repoRoot = Split-Path -Parent $PSScriptRoot
$logRoot = Join-Path $repoRoot '.bk6-test-build'
if (-not (Test-Path -LiteralPath $logRoot -PathType Container)) { New-Item -ItemType Directory -Path $logRoot | Out-Null }

# Resolve the NVM nodejs junction/symlink to the versioned executable. Launching
# the shim through Start-Process can lose the real child's exit code in PS 5.1.
$nodeCommand = Get-Command node.exe -ErrorAction Stop
$nodePath = $nodeCommand.Source
for ($hop = 0; $hop -lt 8; $hop++) {
    $item = Get-Item -LiteralPath $nodePath -ErrorAction Stop
    $targetProperty = $item.PSObject.Properties['Target']
    if (-not $targetProperty -or -not $targetProperty.Value) { break }
    $target = [string]@($targetProperty.Value)[0]
    if (-not [IO.Path]::IsPathRooted($target)) { $target = Join-Path (Split-Path -Parent $nodePath) $target }
    $nodePath = [IO.Path]::GetFullPath($target)
}
if (-not (Test-Path -LiteralPath $nodePath -PathType Leaf)) { throw 'Could not resolve the actual Node executable.' }
Write-Output ('BK6_NODE_EXECUTABLE=' + $nodePath)

function ConvertTo-Win32Argument([string]$Value) {
    if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') { return $Value }
    $builder = New-Object Text.StringBuilder
    [void]$builder.Append('"')
    $slashes = 0
    foreach ($character in $Value.ToCharArray()) {
        if ($character -eq '\') { $slashes++; continue }
        if ($character -eq '"') {
            [void]$builder.Append(('\' * (2 * $slashes + 1)))
            [void]$builder.Append('"')
            $slashes = 0
            continue
        }
        if ($slashes -gt 0) { [void]$builder.Append(('\' * $slashes)); $slashes = 0 }
        [void]$builder.Append($character)
    }
    if ($slashes -gt 0) { [void]$builder.Append(('\' * (2 * $slashes))) }
    [void]$builder.Append('"')
    return $builder.ToString()
}

function Invoke-MonitoredNode([string[]]$NodeArguments, [int]$TimeoutSeconds, [long]$RssLimitBytes, [string]$Label) {
    $stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
    $stdoutPath = Join-Path $logRoot ($Label + '-' + $stamp + '.stdout.log')
    $stderrPath = Join-Path $logRoot ($Label + '-' + $stamp + '.stderr.log')
    $psi = New-Object Diagnostics.ProcessStartInfo
    $psi.FileName = $nodePath
    $psi.WorkingDirectory = $repoRoot
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.Arguments = (($NodeArguments | ForEach-Object { ConvertTo-Win32Argument ([string]$_) }) -join ' ')
    $child = New-Object Diagnostics.Process
    $child.StartInfo = $psi
    if (-not $child.Start()) { throw 'Node process failed to start.' }
    $stdoutTask = $child.StandardOutput.ReadToEndAsync()
    $stderrTask = $child.StandardError.ReadToEndAsync()
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $peakRssBytes = [long]0
    $stopReason = $null
    while (-not $child.HasExited) {
        try {
            $child.Refresh()
            $workingSet = [long]$child.WorkingSet64
            if ($workingSet -gt $peakRssBytes) { $peakRssBytes = $workingSet }
            if ($peakRssBytes -ge $RssLimitBytes) { $stopReason = 'sampled RSS reached configured limit'; break }
        } catch { if ($child.HasExited) { break }; throw }
        if ($timer.Elapsed.TotalSeconds -ge $TimeoutSeconds) { $stopReason = 'execution time budget reached'; break }
        [void]$child.WaitForExit(500)
    }
    if ($stopReason) {
        try { if (-not $child.HasExited) { $child.Kill(); $child.WaitForExit() } }
        catch { throw ('Failed to terminate monitored Node process after ' + $stopReason + ': ' + $_.Exception.Message) }
    } else { $child.WaitForExit() }
    $timer.Stop()
    $stdoutText = $stdoutTask.GetAwaiter().GetResult()
    $stderrText = $stderrTask.GetAwaiter().GetResult()
    [IO.File]::WriteAllText($stdoutPath, $stdoutText, (New-Object Text.UTF8Encoding($false)))
    [IO.File]::WriteAllText($stderrPath, $stderrText, (New-Object Text.UTF8Encoding($false)))
    if ($stdoutText) { $stdoutText.TrimEnd() -split "`r?`n" | ForEach-Object { [Console]::Out.WriteLine($_) } }
    if ($stderrText) { $stderrText.TrimEnd() -split "`r?`n" | ForEach-Object { [Console]::Error.WriteLine($_) } }
    return [pscustomobject]@{
        ExitCode = if ($stopReason) { 124 } else { [int]$child.ExitCode }
        ChildExitCode = if ($child.HasExited) { [int]$child.ExitCode } else { $null }
        TimedOut = [bool]($stopReason -and $stopReason.StartsWith('execution time'))
        StopReason = $stopReason
        ElapsedSeconds = [Math]::Round($timer.Elapsed.TotalSeconds, 1)
        PeakRssMiB = [Math]::Round($peakRssBytes / 1MB, 1)
        StdoutPath = $stdoutPath
        StderrPath = $stderrPath
    }
}

$limitBytes = 4L * 1024L * 1024L * 1024L
if ($MonitorSelfTest) {
    $exitScript = Join-Path $logRoot 'bk6-monitor-exit-test.cjs'
    $hangScript = Join-Path $logRoot 'bk6-monitor-timeout-test.cjs'
    $rssScript = Join-Path $logRoot 'bk6-monitor-rss-test.cjs'
    [IO.File]::WriteAllText($exitScript, 'process.exit(23);', [Text.Encoding]::ASCII)
    [IO.File]::WriteAllText($hangScript, 'setInterval(()=>{},1000);', [Text.Encoding]::ASCII)
    [IO.File]::WriteAllText($rssScript, 'const b=Buffer.alloc(64*1024*1024,1);setTimeout(()=>process.exit(b[0]===1?0:1),2000);', [Text.Encoding]::ASCII)
    $exitResult = Invoke-MonitoredNode -NodeArguments @($exitScript) -TimeoutSeconds 10 -RssLimitBytes $limitBytes -Label 'bk6-monitor-exit-test'
    if ($exitResult.ExitCode -ne 23 -or $exitResult.ChildExitCode -ne 23) { throw ('Node exit-code capture regression: expected 23, observed ' + $exitResult.ChildExitCode) }
    $timeoutResult = Invoke-MonitoredNode -NodeArguments @($hangScript) -TimeoutSeconds 2 -RssLimitBytes $limitBytes -Label 'bk6-monitor-timeout-test'
    if (-not $timeoutResult.TimedOut -or $timeoutResult.ExitCode -ne 124 -or $null -eq $timeoutResult.ChildExitCode) { throw 'Bounded timeout did not terminate and reap the monitored Node process.' }
    $rssResult = Invoke-MonitoredNode -NodeArguments @($rssScript) -TimeoutSeconds 10 -RssLimitBytes $limitBytes -Label 'bk6-monitor-rss-test'
    if ($rssResult.ExitCode -ne 0 -or $rssResult.PeakRssMiB -lt 50) { throw ('RSS sampling regression: expected at least 50 MiB, observed ' + $rssResult.PeakRssMiB) }
    Write-Output ('PASS BK6 monitor self-test: child exit=' + $exitResult.ChildExitCode + '; timeout child terminated=' + ($null -ne $timeoutResult.ChildExitCode) + '; sampled peak RSS MiB=' + $rssResult.PeakRssMiB)
    Write-Output ('BK6_MONITOR_SELFTEST_EXIT=0')
    exit 0
}

$bundlePath = Join-Path $repoRoot '.bk6-test-build\multistage-c3a.mjs'
if (-not (Test-Path -LiteralPath $bundlePath -PathType Leaf)) { throw 'Build the committed BK6-C.3A test bundle before running this wrapper.' }
$nodeArgs = @($bundlePath, '--offline-only')
$timeout = 15 * 60
$label = 'bk6-c3a-bounded-equivalence'
if ($Baseline) { $nodeArgs += '--capture-c2-baseline'; $label = 'bk6-c3a-c2-baseline' }
elseif ($PrepareGrandTour) { $nodeArgs += '--prepare-grand-tour'; $timeout = 120; $label = 'bk6-c3a-prepare-grand-tour' }
elseif ($GrandTour) { $nodeArgs += '--grand-tour-stress'; $timeout = 45 * 60; $label = 'bk6-c3a-grand-tour' }
else { $nodeArgs += '--bounded-memory-equivalence' }

$result = Invoke-MonitoredNode -NodeArguments $nodeArgs -TimeoutSeconds $timeout -RssLimitBytes $limitBytes -Label $label
Write-Output ('BK6_NODE_EXIT=' + $result.ChildExitCode)
Write-Output ('BK6_WRAPPER_EXIT=' + $result.ExitCode)
Write-Output ('BK6_ELAPSED_SECONDS=' + $result.ElapsedSeconds)
Write-Output ('BK6_PEAK_SAMPLED_RSS_MIB=' + $result.PeakRssMiB)
if ($result.StopReason) { Write-Output ('BK6_STOP_REASON=' + $result.StopReason) }
if ($result.ExitCode -ne 0) { exit $result.ExitCode }
exit 0
