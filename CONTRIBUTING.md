# Contributing to EmberDesk

[Report a bug or propose a check](https://github.com/zynxoso/EmberDesk/issues/new/choose). Include the affected workspace, Windows edition and build, application version, elevation state and scan coverage. Remove identifiers and keep raw reports off GitHub. Use [SECURITY.md](SECURITY.md) for security concerns.

EmberDesk uses the [MIT license](LICENSE). Please discuss changes that introduce a new provider, elevation requirement or network request before submitting code.

## Local checks

Follow the [Windows setup instructions](README.md#build-from-source). Run these commands from the repository root.

```powershell
cargo fmt --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo test --locked --workspace
node --test tests/reports.cjs
./scripts/build-release.ps1
```

Keep changes focused. Format Rust with rustfmt and follow the surrounding JavaScript and PowerShell style. A new collector belongs in [collect.ps1](src/collect.ps1). Decide explicitly whether it can run in Full Scan, since that scan includes new sections by default. Keep network requests and directory walks opt-in. Add rule tests for missing data, denied access and a normal result. Document thresholds and likely false positives in [Rules.md](docs/Rules.md).

For a read-only provider smoke test on an authorized Windows device, run `cargo test --locked --release live -- --ignored --nocapture`. The default is Quick Scan. Set `$env:EMBER_CHECK = 'Full'` for the expanded inventory and remove the variable afterwards. Review the printed provider states. An exit code alone cannot establish coverage. Do not run maintenance operations against a working employee machine for a test.

## Pull requests

Describe the support problem, the change and what you tested. Separate fixture results from Windows observations. Include redacted screenshots for UI changes. Keep generated packages, toolchains and local history out of commits. Run [packaging](README.md#build-from-source) for changes to the installer, assets or release process.

