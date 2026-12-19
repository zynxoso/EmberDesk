# <img src="assets/icon.png" width="36" height="36" alt=""> EmberDesk

EmberDesk is a Windows desktop app for IT support technicians. Open it on the affected PC to see who’s signed in, which account is running the checks, and what Windows reports about performance, storage and connectivity. Inspect a finding, repeat the relevant checks and copy a summary into the ticket.

**[Download the Windows x64 installer](https://github.com/zynxoso/EmberDesk/releases/download/v0.1.1/EmberDesk-Setup-x64.exe)** · [Standalone executable](https://github.com/zynxoso/EmberDesk/releases/download/v0.1.1/EmberDesk.exe) · [Release notes and checksums](https://github.com/zynxoso/EmberDesk/releases/tag/v0.1.1)

**0.1.1 is an unsigned prerelease.** Read the [installation instructions](#installation) and [validation notes](docs/Validation.md) before deploying it.

![EmberDesk dashboard after eight Quick Scan checks, showing CPU and memory usage, disk space and Windows account context. Identifiers are hidden.](docs/images/dashboard.png)

## Installation

Use a Windows x64 PC with the Microsoft Edge WebView2 Runtime and Windows PowerShell 5.1. Development testing used Windows 11 Pro build 26100. Windows 10 x64 remains unverified.

1. Open [Releases](https://github.com/zynxoso/EmberDesk/releases) and expand **Assets**. Choose **`EmberDesk-Setup-x64.exe`** for a per-user installation or `EmberDesk.exe` to run directly. Both use the same local settings and history.
2. Check the file against [the release checksums](docs/releases/0.1.1.md#verify-a-download). The executables are unsigned. Follow your organization’s software approval process if Windows blocks them.
3. Run setup as the intended user, choose a folder and optionally add a desktop shortcut. Open EmberDesk from Start. The app uses the current process permissions. It can scan without elevation, though some checks may be restricted.

To upgrade, close EmberDesk and run the new installer. To remove it, use **Settings → Apps → Installed apps**. The interactive uninstaller offers to remove preferences, scan history and the WebView cache. Exported files and battery reports remain. For the standalone build, close the app and remove its executable.

## A slow PC on a support call

1. Let **Quick Scan** finish. Check **Scan History** for unavailable or restricted checks before drawing conclusions.
2. Ask the employee to repeat the slow task. Watch **Performance** for about 20 seconds, then sort **Processes** by CPU or private memory. A single spike won’t trigger the sustained CPU rule.
3. Select a finding to compare the observation with the threshold. If the slowdown coincides with an application crash, check **Event Logs** against the time the employee reported.
4. Choose a relevant action only after reviewing its effects. Repeat the task and the checks, then use **Copy summary** or preview a report before sharing it.

[See the 18 guided troubleshooting paths](docs/images/troubleshoot.png) or look up the [data source and limitations for a symptom](docs/Coverage.md).

## What the scans cover

- **Quick Scan** checks the device, process identity, fixed volumes, adapters, restart markers, join state, processor and network profile. The dashboard separates local administrator membership from application elevation.
- **Full Scan** adds hardware and driver inventories, service and startup state, installed software, update history, protection providers, printers, power and sampled Windows errors. Open an individual workspace to load missing checks or use **F5** to refresh it.
- **Findings** show evidence, possible causes and a way to verify the result. The [rules](docs/Rules.md) group repeated events and flag conditions such as low free space or reported device errors. A completed query only establishes that data was collected.
- **Repair Center** can flush DNS, restart the print spooler, run SFC verification or DISM image diagnostics, and generate a battery report. Each operation asks for confirmation. Windows handles elevation for the first four. Review the follow-up checks and retry the original task.

## Privacy and permissions

EmberDesk reads local device and account identifiers, adapter addresses, process and software names, and event metadata. The console user can differ from the process account, especially when a technician launches a tool under alternate credentials. Account classification and group membership describe the process identity.

The app keeps inventory in memory. By default it saves up to 50 scan summaries and 50 action records in WebView2 local storage under `%LOCALAPPDATA%\EmberDesk\WebView`. Disable saving and clear existing history separately in **Settings**. Closing the app ends its monitoring. It installs no background service.

Quick and Full Scan exclude the active path test and folder traversal. **Network → Run external tests** sends an echo to the first configured IPv4 gateway, resolves `www.microsoft.com` and sends an HTTPS HEAD request to that host. Use it only with permission. Windows providers and tools can have their own network behavior.

**Reports** offers executive, technician and support-ticket views. Export PDF, HTML or JSON, or use CSV for technician inventory. Redaction starts on and withholds identifiers, free text and raw observations. Review the preview before sharing. Direct copies from tables and Windows battery reports can contain identifiers.

## Build from source

On Windows x64, install stable Rust for `x86_64-pc-windows-msvc`, Visual Studio 2022 Build Tools with Desktop development with C++, and a Windows SDK. Run in PowerShell 7 from the repository root. Cargo fetches locked dependencies on the first build.

```powershell
./scripts/build-release.ps1
```

This runs a locked release build with local compiler paths remapped. Run `target\release\EmberDesk.exe` to try it. The HTML, CSS, JavaScript, fonts and icons are embedded. Node.js is only needed for the report tests.

For distribution, install Inno Setup 6 and put `ISCC.exe` on PATH, or pass its path with `-Compiler`.

```powershell
./scripts/package.ps1
```

The script builds and verifies the application, setup program, source ZIP and `SHA256SUMS.txt` in `dist\`. See [Contributing](CONTRIBUTING.md) for tests and live provider checks.

## Code and documentation

Rust owns the Tao window and runs the collectors and diagnostic rules. Wry hosts the bundled interface in WebView2. Native Windows APIs supply the initial device readings and live counters. Windows PowerShell runs selected provider queries in bounded batches. [Architecture](docs/Architecture.md) traces a scan from the UI to the Windows providers and back.

- [Technician guide](docs/Technician.md) · [Coverage by symptom](docs/Coverage.md) · [Rule thresholds](docs/Rules.md)
- [Test results and known limitations](docs/Validation.md) · [Change history](CHANGELOG.md)
- [Report a bug or suggest a change](https://github.com/zynxoso/EmberDesk/issues/new/choose) · [Security reporting](SECURITY.md)

## Licensing

EmberDesk is licensed under the [MIT License](LICENSE). Bundled assets retain their own licenses. [Figtree](assets/figtree-LICENSE.txt) uses the SIL Open Font License 1.1, [Lucide](assets/lucide-static-LICENSE.txt) uses ISC with MIT terms for Feather-derived icons, and [jsPDF](assets/jspdf-LICENSE.txt) uses MIT. See also the [Rust dependency notices](assets/rust-LICENSE.txt).

