# Technician triage matrix

Start with the symptom, timing, workload, location and recent changes. Separate the interactive user from the technician context. Capture a baseline before changing anything. Reproduce with consent and compare under the same conditions. A successful query certifies only data availability.

**A** indicates automatic checks or sampling, **F** indicates full or targeted checks and **M** requires manual context or an explicit test. Read as current user unless marked P (policy or administrator may be needed). Actions opening Windows settings leave change control with the technician.

|Complaint|Evidence and source|Procedure and limit|Action and validation|
|---|---|---|---|
|Slow, high CPU|A GetSystemTimes, F formatted process counters|Compare sustained samples and top tasks during repro. Short bursts are normal.|Review Startup, repeat workload and compare CPU.|
|Freezes, memory|A GlobalMemoryStatusEx, F paging counters, process responses|Check simultaneous pressure, page reads and application hangs. Background windows can be busy.|Save work, reduce load manually and repeat.|
|Low space, install failure|A volume capacity, F physical disk health P, M directory sizes|Compare free bytes with package needs. Logical sizes exclude links and inaccessible files.|Preview in Storage Settings, approve cleanup there, remeasure and retry install.|
|App crash|F Application events and installed versions|Compare provider and ID times with reported app. Groups may contain different apps.|Inspect Event Viewer, use approved app repair, reproduce.|
|Restart, blue screen|F System events 41, 1001, 6008 P|Correlate power loss and bugchecks. No dump analysis.|Check Reliability Monitor and vendor diagnostics. Verify after normal use.|
|Offline or intermittent|A NIC and route, F profile, M gateway echo|Check link, DHCP and route in order. ICMP may be blocked.|Check cable and network settings. Repeat on same link.|
|DNS, application access|M resolver and HTTPS test|Test a disclosed public endpoint. Proxy and policy can interfere.|Flush resolver only on stale-cache evidence. Repeat lookup and affected app.|
|Wi-Fi|F WLAN status|Compare signal and profile near access point. Location policy may hide details.|Open Wi-Fi settings, verify association and route.|
|VPN, remote work|F Windows VPN, proxy flags|Compare routes before and after authorized connection. Third-party tunnels may be absent.|Open VPN settings and retry approved work resource.|
|Account, domain|A CIM, token, dsregcmd, F Group Policy P|Compare process with interactive session, AD with device join. No trust or credential tests.|Review work account with administrator. Verify correct session and resource.|
|Update, servicing|A restart markers, F WUA history, M SFC/DISM P|Check recurring failures and free space. History is not current compliance.|Open Update, verify integrity with approval, recheck history after retry.|
|Activation|F SoftwareLicensingProduct|Check Windows license state. Volume licensing can depend on work network.|Review Activation and repeat on corporate connection.|
|Driver, USB|F PnP status, signed driver inventory|Match current code to device. Disabled may be intentional.|Use Device Manager with approved drivers, reconnect and rescan.|
|Audio, mic, camera|F endpoints and PnP, M app permissions|Verify selected input and consent. Enumeration cannot detect quality.|Open Sound or Privacy, test affected app.|
|Second screen|F video controller and monitor inventory|Compare expected displays. Docks and remote sessions change enumeration.|Use Display settings, retest cable and rescan.|
|Print|F Spooler and printer CIM, job counts P|Confirm exact queue. Offline flags can be stale.|Warn users before restarting spooler. Refresh queue and test page.|
|Services|F service CIM, System events|Compare exit status and start mode. Trigger stops are normal.|Inspect dependencies in Services, verify expected workload.|
|Battery drain|F battery CIM and powercfg P|Compare full/design capacity to runtime. Firmware may omit fields.|Generate local battery report, verify under equivalent load.|
|OneDrive sync|F installed apps, processes, startup, M status|Confirm client, account, quota and sync errors with employee. No file inspection.|Check client status and verify agreed test file.|
|Protection|F SecurityCenter2, Defender, BitLocker, TPM, firewall P|Check managed provider before interpreting individual flags.|Open Windows Security, verify effective policy with IT.|

