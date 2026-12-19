# EmberDesk field guide


## During the call

1. Launch normally under the employee's Windows session with consent. Quick Scan reads the local machine. An already elevated parent can produce an elevated process. Confirm the process account and console user before interpreting membership. Registration belongs to the process user. Entra join belongs to the machine.
2. Check Scan History for coverage. Partial results can still guide investigation. Cancel stops outstanding local scan queries. Completed results stay visible. Recheck timestamps, especially after cancellation. Refresh current workspace with F5. Use Full Scan for expensive inventories and the last 30 days of sampled local errors. A module opens its missing providers when idle. A module selected during another scan queues missing checks. Refresh after cancellation.
3. Select a finding for the evidence snapshot, possible explanations and follow-up. Select a table row for complete values. Sort with column headings, use Ctrl+F for filtering, Ctrl+K for commands, Ctrl+B for the navigation rail, Ctrl+E for reports and Escape for dismissal. Right-click a row to inspect it. Technical values copied directly from modules can contain identifiers.

## Reproduce the symptom

4. For intermittent slowdowns use Troubleshoot, choose the symptom and enter the employee's observation. Allow at least 20 seconds of visible sampling while reproducing. Compare high CPU or memory with Processes and Throughput, then check Events. See the [triage matrix](Coverage.md) for other diagnostic sequences.
5. For connectivity review Network, Wi-Fi and VPN. Only use the external test with permission. It sends ICMP to the first configured IPv4 gateway, DNS for www.microsoft.com and a HEAD request to that HTTPS host. The remote endpoint sees the source address. Results do not establish access to the employee's resource. Confirm the actual application separately.

## Verify and document

6. Repair Center lists effects, privileges and recheck scope. When evidence is missing or older than two minutes, select the action once to capture a baseline and again to review it. Confirm in the native prompt and respond to standard UAC if appropriate. Keep EmberDesk open. Check the exit code, Windows console or logs, refreshed values and the original symptom. Flushing DNS does not prove a name resolves. Repeat the approved test. A stopped spooler can interrupt other users. Check permissions and jobs first. Integrity scans do not replace files. Battery reports are unredacted HTML under `%LOCALAPPDATA%\EmberDesk`.
7. Return to the guided workflow to repeat checks and record verification. Use Reports for a preview, notes and executive, technician or ticket output. CSV exports inventory as one field per row. PDF substitutes unsupported characters. Prefer HTML for multilingual text. Review every export. Default redaction withholds free text, raw observations and many identifiers. Check the preview for remaining sensitive context. Disabling it includes local details. Dashboard ticket copy always redacts. Copy inside Reports follows the selected privacy setting.
8. Settings controls density, motion, solid panels, thresholds and future history persistence. Clear existing history separately. Files already exported are independent. Close the app when done. No background monitoring is installed.


