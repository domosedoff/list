$ErrorActionPreference = 'Stop'

$release = (Resolve-Path $PSScriptRoot).Path
$source = Join-Path $release 'source'
$r5 = Join-Path (Split-Path (Split-Path $release -Parent) -Parent) 'site-candidates/20261124-r5'
$archive = Join-Path $release 'listvennitsa-site-20261124-r6.tar.gz'
$checksumsPath = Join-Path $release 'CHECKSUMS.sha256'
$baseChecksumsPath = Join-Path $release 'BASE_CHECKSUMS.sha256'
$manifestPath = Join-Path $release 'MANIFEST.json'

foreach ($path in @($archive, $checksumsPath, $baseChecksumsPath, $manifestPath, (Join-Path $release 'deploy-r6.sh'))) {
    if (Test-Path -LiteralPath $path) { throw "Refusing to overwrite existing release artifact: $path" }
}

$sourceRoot = (Resolve-Path $source).Path
$sourceFiles = @(Get-ChildItem -LiteralPath $sourceRoot -File -Recurse | Sort-Object FullName)
if ($sourceFiles.Count -ne 61) { throw "Expected 61 source files, found $($sourceFiles.Count)" }
if ($sourceFiles.FullName -match '[\\/](node_modules|\.next)([\\/]|$)') { throw 'Build output or dependencies found in release source' }

$baselineRoot = Join-Path $r5 'source'
$baselineHashes = @{}
Get-ChildItem -LiteralPath $baselineRoot -File -Recurse | ForEach-Object {
    $relative = $_.FullName.Substring((Resolve-Path $baselineRoot).Path.Length + 1).Replace('\', '/')
    $baselineHashes[$relative] = (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLowerInvariant()
}

$manifestFiles = @()
$added = @()
$modified = @()
foreach ($file in $sourceFiles) {
    $relative = $file.FullName.Substring($sourceRoot.Length + 1).Replace('\', '/')
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash.ToLowerInvariant()
    $manifestFiles += [pscustomobject]@{ path = $relative; bytes = $file.Length; sha256 = $hash }
    if (!$baselineHashes.ContainsKey($relative)) { $added += $relative }
    elseif ($baselineHashes[$relative] -ne $hash) { $modified += $relative }
}
$removed = @($baselineHashes.Keys | Where-Object { $manifestFiles.path -notcontains $_ } | Sort-Object)
$changed = @($added + $modified | Sort-Object)
if ($added.Count -ne 3 -or $modified.Count -ne 4 -or $removed.Count -ne 0) {
    throw "Unexpected r5-to-r6 diff: added=$($added.Count), modified=$($modified.Count), removed=$($removed.Count)"
}

$checksumLines = @($manifestFiles | ForEach-Object { "$($_.sha256)  $($_.path)" })
[System.IO.File]::WriteAllLines($checksumsPath, [string[]]$checksumLines, [System.Text.Encoding]::ASCII)
Copy-Item -LiteralPath (Join-Path $r5 'CHECKSUMS.sha256') -Destination $baseChecksumsPath

& tar.exe -czf $archive -C $sourceRoot .
if ($LASTEXITCODE -ne 0) { throw "tar failed with exit code $LASTEXITCODE" }
$archiveEntries = @(& tar.exe -tzf $archive)
if ($LASTEXITCODE -ne 0) { throw 'Archive listing failed' }
if ($archiveEntries | Where-Object { $_ -match '(^/|(^|/)\.\.(/|$)|(^|/)\.next(/|$)|(^|/)node_modules(/|$))' }) {
    throw 'Unsafe archive path or build/dependency output detected'
}

$archiveFile = Get-Item -LiteralPath $archive
$manifest = [ordered]@{
    release = 'listvennitsa-site-20261124-r6'
    state = 'reviewed-candidate'
    base_release = '20261124-r5'
    archive = [ordered]@{
        file = 'listvennitsa-site-20261124-r6.tar.gz'
        bytes = $archiveFile.Length
        sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    }
    source_file_count = $manifestFiles.Count
    changed_file_count = $changed.Count
    removed_file_count = $removed.Count
    changed_from_base = $changed
    files = $manifestFiles
}
$json = ConvertTo-Json -InputObject $manifest -Depth 8
[System.IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))

[pscustomobject]@{
    SourceFiles = $manifestFiles.Count
    Added = ($added -join ', ')
    Modified = ($modified -join ', ')
    Removed = ($removed -join ', ')
    ArchiveBytes = $archiveFile.Length
    ArchiveSHA256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    ManifestSHA256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $manifestPath).Hash.ToLowerInvariant()
    ChecksumsSHA256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $checksumsPath).Hash.ToLowerInvariant()
    BaseChecksumsSHA256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $baseChecksumsPath).Hash.ToLowerInvariant()
} | Format-List
