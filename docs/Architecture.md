# How a scan runs

The installed and standalone builds use the same executable. [build.rs](../build.rs) embeds the icon, version and [asInvoker manifest](../assets/EmberDesk.manifest). Inno Setup registers the per-user installation and shortcuts. There is no server process for the interface.

```mermaid
flowchart TD
    UI["Local HTML, CSS and JavaScript in WebView2"] <-->|"Wry messages and JSON results"| Host["Rust host and Tao event loop"]
    Host --> Native["Win32 counters, registry and token"]
    Host --> Scan["Scan scheduler"]
    Scan --> Collect["Windows PowerShell sections"]
    Collect --> Providers["CIM, event logs and Windows utilities"]
    Collect --> Rules["Evidence and rules"]
    Rules --> Host
    Host --> Actions["Confirmed maintenance actions"]
    Actions --> OS["Fixed Windows tools and UAC"]
```

## From launch to a finding

1. [main.rs](../src/main.rs) serves embedded assets through Wry’s custom protocol. [platform.rs](../src/platform.rs) reads baseline data without waiting for CIM. The interface requests CPU and memory samples every two seconds while visible. The host keeps up to 90 readings.
2. [scan.rs](../src/scan.rs) selects named sections of [collect.ps1](../src/collect.ps1). Quick Scan has eight sections. Full Scan excludes Gateway, DNS, HTTPS and Space. Those require a separate selection. Most scans can use two concurrent batches. Quick Scan uses one on machines reporting four or fewer available processors.
3. Each PowerShell process runs without a profile or interactive input. The host reads newline-delimited JSON. Each section can return up to 3,000 rows. A response line must be smaller than 4 MiB. The time budget per pending result is 20 seconds, or 60 for folder analysis. The first budget includes process startup.
4. A scan generation invalidates old callbacks on cancellation or replacement. A mutex serializes scan handovers. Results already delivered stay in the page cache until refreshed. Inspect timestamps when comparing modules.
5. [rules.rs](../src/rules.rs) produces findings separately from rendering. Event refreshes use an overlapping time cursor with deduplication by log, record and timestamp. Groups use log, provider and event ID. See [rule details](Rules.md).
6. [app.js](../ui/app.js) displays results, windows the table rows and manages guided workflows. [reports.js](../ui/reports.js) builds the export model and applies redaction. Rust opens the native file picker and writes the chosen format.

## Permissions and storage

[actions.rs](../src/actions.rs) separates toolbox shortcuts from five confirmed maintenance operations. Four use fixed commands with the Windows runas verb. The battery report runs under the current account. An exit code or a refreshed service state cannot establish that the employee’s problem is resolved.

The WebView profile holds preferences, scan coverage and action summaries. Raw inventories and sample history are session data. The app does not upload reports. Network tests, Windows tools, provider behavior and direct clipboard copies have distinct privacy implications. See the [field guide](Technician.md).

