# Validation and known limitations

## 0.1.1 preview

This is an unsigned Windows x64 evaluation build. The release package uses the Figtree interface. No production repair was performed.

| Check | Local result |
|---|---|
| Build | Stable Rust 1.100.1 for x86_64-pc-windows-msvc. Formatting, Clippy and a locked release build passed. |
| Automated tests | 13 Rust tests and 4 Node.js report tests passed. The live provider test is separate and ignored by default. |
| Application | Launched the 0.1.1 executable and inspected the dashboard on Windows 11 Pro build 26100. |
| Documentation capture | A separate local build masked identifiers before capturing the real WebView2 dashboard and Troubleshoot page. Quick Scan completed eight checks. All 18 workflow icons rendered after correcting the icon lookup. No simulated measurements were used. |
| Packaging | Checked Inno Setup compilation, embedded product versions, AMD64 application header, source archive contents and SHA-256 digests. |
| Not tested | GitHub-hosted CI, installation, upgrades, uninstall and operations that change machine state. No isolated Windows installation was available for lifecycle tests. |

The release checks do not establish Windows 10 compatibility or verify results across enterprise configurations. The screenshots show a workgroup machine with an elevated process. Their redaction is specific to the documentation build. The normal dashboard shows local identifiers.

## Known limitations

- **Identity.** Windows reports the console user separately from the process owner. Account source can fall back to SID and group evidence. A join flag does not establish enrollment, effective policy or another account’s privileges. Real AD, Entra, hybrid, alternate credential and filtered-token sessions need testing.
- **Collection.** Empty results and unrecognized permission errors can both appear as Unavailable. A collected section can still have missing fields. Hardware inventory and storage reliability counters depend on Windows providers. Some WLAN and power output depends on locale. Registry inventories can omit packaged or portable apps.
- **Time and scope.** CPU and memory have short sample histories. Paging, disk and network throughput are snapshots. Event analysis samples two logs. Group time filters use the latest timestamp, and counts reflect the retained sample. Folder analysis covers three directories, skips links and can be partial. It cannot estimate reclaimable space.
- **Verification.** Repair Center compares provider summaries. Confirm name resolution, application behavior and servicing results separately. Windows tools opened from the toolbox are outside EmberDesk’s activity record.
- **Reporting.** Large exports can block the interface. PDF substitutes unsupported characters. Use HTML for non-Latin scripts. Report redaction does not apply to raw table copies or Windows battery reports.
- **Resources.** WebView2 adds multiple processes. The earlier build missed startup and memory targets. No controlled performance comparison has been made for 0.1.1.

## Historical validation 0.1.0

The following observations belong to the local 0.1.0 evaluation build. They predate the Figtree update.

### Benchmark

One development workstation running Windows 11 Pro x64 build 26100, Ryzen 3 PRO 2100GE, four logical processors, 7.9 GiB usable RAM. Local administrator, elevated workgroup session. WebView2 152.0.4191.66. Observations during development with other applications active, including compiler load. These are individual runs, not controlled cold-boot medians.

|Measurement|Initial interactive run|Revised run|Assessment|
|---|---:|---:|---|
|Rust main entry to web UI ready message|2.233 s|2.231 s|Failed 2 s budget. Excludes process creation and final paint.|
|First Device provider response since main|19.825 s|9.005 s|Failed 5 s for full CIM details. Revised initial view already showed native processor, model, OS, disk and memory before provider completion.|
|Quick Scan, eight results|21 s|11 s|Passed 15 s target on second run. Status time rounded down.|
|Largest reported UI long task|664 ms|No long task reported at inspection|One session observation, not a stall guarantee.|
|Summed process working sets|422.8 MiB|405.9 MiB|Failed 150 MB budget. Revised Rust host alone was 23.8 MiB.|
|Process tree CPU over nominal 10 s after scan|7.46%|3.24%|Still material. Not a quiescent lab measurement.|

Working sets include six WebView2 children and can double-count shared pages. CPU uses the difference of summed process CPU seconds divided by four processors and ten seconds. Measurements are approximate. Initial total CPU reached 100% with compilers active. Revised scheduling uses a single Windows PowerShell batch on machines with up to four logical CPUs during Quick Scan. Native registry and disk reads supply initial values. Different background load precludes attributing the entire improvement to this change. 

### QA status

|Status|Scope|
|---|---|
|Passed|MSVC x64 release build, formatting, workspace Clippy and Rust unit tests. See tests in src for coverage. Separate Node tests cover CSV formula handling, HTML escaping, technician text and redaction.|
|Passed with incomplete provider coverage|Read-only live Full provider run on the development machine finished in 15.05 s before final optimizations. First device result 3.74 s. Includes 151 process rows, 133 device rows and 204 application entries on that run. Update history restricted, battery absent and several providers unavailable. The live test exercises the path and prints coverage, it does not assert optional provider success.|
|Passed|Opened actual release app, checked startup, automatic Quick Scan, dashboard, sustained CPU finding and inspection, command palette, settings, dark and light themes, report preview, native Save As and redacted PDF file creation. Rechecked revised native startup, IPv4 and eight completed quick checks. Approximate 1260 × 840 client.|
|Passed|Installer compiled with Inno Setup. Source archive built from an explicit allowlist.|
|Blocked|No isolated Windows installation or Windows Sandbox executable available for install, upgrade, installed launch and uninstall tests.|
|Not tested|Windows 10, real AD, Entra and hybrid devices, standard or alternate users, filtered administrator tokens, non-English providers, laptop batteries, managed endpoints, remote sessions, third-party antivirus combinations, disconnected networks and actual repair execution.|
|Not tested|Full display matrix at 1366 × 768, 1920 × 1080 and 2560 × 1440 across 100–200% scaling, screen reader qualification, complete keyboard traversal, long-session soak, real external network probes and every toolbox utility.|
|Failed then corrected|First launch showed an empty shell due to a browser global name collision. The second launch populated. PowerShell 5.1 address serialization was subsequently corrected and verified.|
|Failed|Latency and memory budgets above. No signing certificate supplied.|

Queued scans and repair baselines were added late in the 0.1.0 cycle and compiled without a full interactive retest.

## Pilot sequence

Use a fresh Windows VM snapshot with WebView2. Install per user, check optional shortcuts, verify standard token status, perform quick and full scans, then test cancelled and overlapping requests. Review scan coverage and compare against Windows tools. Export all formats and check a seeded identifier is absent by default. Exercise repair paths only in a disposable environment with consent. Reinstall over the same directory, verify preferences and shortcuts, then uninstall both with and without preference retention across snapshots. Confirm no application-owned processes or service remain.

