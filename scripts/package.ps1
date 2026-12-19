#requires -Version 7.0
param([string]$Compiler = 'ISCC.exe', [switch]$NoBuild)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
    if (!$NoBuild) { & ./scripts/build-release.ps1 }
    $version = (Get-Content Cargo.toml -Raw | Select-String '(?m)^version\s*=\s*"([^"]+)"').Matches[0].Groups[1].Value
    if (!$version) { throw 'Missing package version' }
    $exe = Get-Item 'target/release/EmberDesk.exe'
    if ($exe.VersionInfo.ProductVersion -ne $version) { throw 'Application version mismatch' }
    $bytes = [IO.File]::ReadAllBytes($exe.FullName)
    if ([BitConverter]::ToUInt16($bytes, [BitConverter]::ToInt32($bytes, 60) + 4) -ne 0x8664) {
        throw 'Expected a Windows AMD64 application'
    }
    if ([Text.Encoding]::ASCII.GetString($bytes) -match '(?i)[a-z]:[\\/]users[\\/]') {
        throw 'Local profile path in executable. Rebuild with scripts/build-release.ps1.'
    }

    New-Item -ItemType Directory -Force dist | Out-Null
    Copy-Item -LiteralPath $exe.FullName -Destination dist/EmberDesk.exe
    & $Compiler /Q installer/EmberDesk.iss
    if ($LASTEXITCODE) { throw 'Installer compilation failed' }
    $setup = Get-Item dist/EmberDesk-Setup-x64.exe
    # Inno Setup pads string version resources with spaces.
    if ($setup.VersionInfo.ProductVersion.Trim() -ne $version -or
        $setup.VersionInfo.FileVersion.Trim() -ne "$version.0") { throw 'Setup version mismatch' }

    # Only reviewed files belong in a source release, even in a dirty checkout.
    $files = @(
        '.cargo/config.toml', '.gitignore', '.github/workflows/ci.yml',
        '.github/ISSUE_TEMPLATE/bug_report.yml', '.github/ISSUE_TEMPLATE/feature_request.yml',
        '.github/pull_request_template.md', 'Cargo.toml', 'Cargo.lock', 'build.rs',
        'README.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'SECURITY.md', 'LICENSE',
        'assets/EmberDesk.ico', 'assets/EmberDesk.manifest', 'assets/icon.png', 'assets/icons.json',
        'assets/figtree.woff2', 'assets/figtree-ext.woff2', 'assets/pdf.js',
        'assets/figtree-LICENSE.txt', 'assets/jspdf-LICENSE.txt',
        'assets/lucide-static-LICENSE.txt', 'assets/rust-LICENSE.txt',
        'docs/Architecture.md', 'docs/Technician.md', 'docs/Coverage.md', 'docs/Rules.md',
        'docs/Validation.md', 'docs/releases/0.1.1.md', 'docs/images/dashboard.png',
        'docs/images/troubleshoot.png', 'docs/images/social-preview.png',
        'installer/EmberDesk.iss', 'scripts/build-release.ps1', 'scripts/package.ps1',
        'scripts/dev.ps1', 'scripts/icon.py', 'src/actions.rs', 'src/collect.ps1',
        'src/main.rs', 'src/platform.rs', 'src/rules.rs', 'src/scan.rs',
        'ui/app.js', 'ui/index.html', 'ui/reports.js', 'ui/style.css', 'tests/reports.cjs'
    )
    $zip = Join-Path $PWD 'dist/EmberDesk-source.zip'
    $stage = "$zip.part"
    $stream = [IO.File]::Create($stage)
    try {
        $archive = [IO.Compression.ZipArchive]::new($stream, 'Create')
        try {
            foreach ($name in $files) {
                $path = (Get-Item -LiteralPath $name).FullName
                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $path, $name) | Out-Null
            }
        } finally { $archive.Dispose() }
    } finally { $stream.Dispose() }

    $archive = [IO.Compression.ZipFile]::OpenRead($stage)
    try {
        if ($archive.Entries.Count -ne $files.Count) { throw 'Source file count mismatch' }
        foreach ($name in $files) {
            $inputStream = $archive.GetEntry($name).Open()
            try { $hash = (Get-FileHash -InputStream $inputStream -Algorithm SHA256).Hash }
            finally { $inputStream.Dispose() }
            if ($hash -ne (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash) {
                throw "Archive mismatch for $name"
            }
        }
    } finally { $archive.Dispose() }
    [IO.File]::Move($stage, $zip, $true)

    $artifacts = 'dist/EmberDesk-Setup-x64.exe', 'dist/EmberDesk.exe', $zip
    Get-FileHash -Algorithm SHA256 -LiteralPath $artifacts | ForEach-Object {
        "$($_.Hash)  $(Split-Path $_.Path -Leaf)"
    } | Set-Content dist/SHA256SUMS.txt -Encoding ascii
    Get-Content dist/SHA256SUMS.txt | ForEach-Object {
        $expected, $name = $_ -split '  ', 2
        if ((Get-FileHash -LiteralPath (Join-Path dist $name)).Hash -ne $expected) {
            throw "Digest mismatch for $name"
        }
    }
    Write-Output "Verified EmberDesk $version, installer, $($files.Count) source files and SHA-256 manifest."
} finally { Pop-Location }


