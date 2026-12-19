$root = Split-Path $PSScriptRoot
$env:CARGO_HOME = Join-Path $root '.build/cargo'
$env:RUSTUP_HOME = Join-Path $root '.build/rust'
$env:Path = "$env:CARGO_HOME\bin;$env:Path"

