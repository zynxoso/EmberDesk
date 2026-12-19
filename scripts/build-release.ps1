# Use PowerShell 7. Keep paths in Rust diagnostics independent of the build account.
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot)
$previous = $env:CARGO_ENCODED_RUSTFLAGS
try {
    $cargoHome = if ($env:CARGO_HOME) { [IO.Path]::GetFullPath($env:CARGO_HOME) } else { Join-Path $HOME '.cargo' }
    # Encoded flags replace .cargo/config.toml flags. Retain the MSVC hardening settings.
    $flags = @(
        '-C', 'target-feature=+crt-static', '-C', 'control-flow-guard=yes',
        "--remap-path-prefix=$HOME=/home/builder",
        "--remap-path-prefix=$PWD=/emberdesk",
        "--remap-path-prefix=$cargoHome=/cargo"
    )
    $env:CARGO_ENCODED_RUSTFLAGS = $flags -join [char]31
    cargo build --release --locked --target-dir target
    if ($LASTEXITCODE) { throw 'Release build failed' }
} finally {
    $env:CARGO_ENCODED_RUSTFLAGS = $previous
    Pop-Location
}

