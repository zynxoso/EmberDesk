use serde_json::{Value, json};
use std::collections::BTreeMap;

pub fn events(rows: &[Value]) -> Vec<Value> {
    let mut groups = BTreeMap::new();
    for row in rows {
        let id = format!("{}:{}:{}", row["Log"], row["Provider"], row["ID"]);
        let v = groups.entry(id).or_insert_with(|| {
            let mut v = row.clone();
            v["Count"] = 0.into();
            v
        });
        let n = v["Count"].as_u64().unwrap_or(0) + 1;
        if row["Epoch"].as_i64() > v["Epoch"].as_i64() {
            *v = row.clone()
        }
        v["Count"] = n.into();
        v["Meaning"] = event_label(row).into();
    }
    let mut out: Vec<_> = groups.into_values().collect();
    out.sort_by_key(|v| std::cmp::Reverse(v["Epoch"].as_i64()));
    out
}
fn event_label(r: &Value) -> &'static str {
    match (
        r["Provider"].as_str().unwrap_or(""),
        r["ID"].as_i64().unwrap_or(0),
    ) {
        ("Microsoft-Windows-Kernel-Power", 41) | ("EventLog", 6008) => "Unexpected shutdown",
        ("Application Error", 1000) => "Application crash",
        ("Application Hang", 1002) => "Application hang",
        ("Microsoft-Windows-WER-SystemErrorReporting", 1001) => "Bugcheck report",
        ("Microsoft-Windows-WindowsUpdateClient", _) => "Windows Update error",
        ("Service Control Manager", _) => "Service control error",
        ("disk" | "Ntfs" | "storahci" | "stornvme", _) => "Storage error",
        ("Microsoft-Windows-PrintService", _) => "Print error",
        ("Microsoft-Windows-DNS-Client" | "Tcpip", _) => "Network error",
        _ => "Provider error",
    }
}
pub fn membership(ad: Option<bool>, entra: Option<bool>) -> &'static str {
    match (ad, entra) {
        (Some(true), Some(true)) => "Hybrid joined",
        (Some(true), _) => "AD domain joined",
        (Some(false), Some(true)) => "Entra joined",
        (Some(false), Some(false)) => "Workgroup",
        (Some(false), None) => "Workgroup · Entra unknown",
        (None, Some(true)) => "Entra joined · AD unknown",
        _ => "Unknown",
    }
}
pub fn source(s: &str) -> &'static str {
    match s {
        "Local" => "Local account",
        "AzureAD" | "AzureActiveDirectory" => "Entra account",
        "ActiveDirectory" => "Domain account",
        "MicrosoftAccount" => "Microsoft account",
        _ => "Unknown",
    }
}
pub fn interpret(key: &str, rows: &[Value], state: &str, limit: f64) -> Vec<Value> {
    let mut out = vec![];
    let mut add = |severity: &str,
                   title: &str,
                   evidence: String,
                   expected: &str,
                   cause: &str,
                   impact: &str,
                   step: &str,
                   action: &str| {
        if out.len() >= 120 {
            return;
        }
        out.push(json!({"severity":severity,"title":title,"observed":evidence,"expected":expected,"cause":cause,"impact":impact,"step":step,"action":action,"confidence":if matches!(severity,"Low"|"Informational"|"Medium"){"Moderate"}else{"High"},"method":key,"id":format!("ED-{key}-{}",out.len()+1)}));
    };
    if state == "Access Restricted" {
        add(
            state,
            "Windows restricted this check",
            key.into(),
            "Provider readable",
            "User rights or organizational controls",
            "Coverage is incomplete.",
            "Verify authorization and policy. Ask an authorized administrator to repeat this check if needed.",
            "",
        );
        return out;
    }
    if rows.is_empty() {
        return out;
    }
    if key == "Network" {
        let up: Vec<_> = rows.iter().filter(|r| r["Status"] == "Up").collect();
        if up.is_empty() && rows.iter().all(|r| r["Status"].is_string()) {
            add(
                "Medium",
                "No active network link",
                format!("{} adapters inspected", rows.len()),
                "At least one adapter up when online",
                "Cable, wireless radio or disconnected profile",
                "Online resources may be unavailable.",
                "Check link lights and airplane mode. Reconnect to the intended network.",
                "Network Connections",
            );
        } else if !up.is_empty() && up.iter().all(|r| r["Gateway"] == "") {
            add(
                "Low",
                "No gateway on active links",
                "No adapter reported a gateway".into(),
                "A routed path for external access",
                "Isolated network, VPN routing or DHCP",
                "External destinations may be unreachable.",
                "Check the intended route and lease before changing settings.",
                "Network Connections",
            );
        }
    }
    if key == "Updates"
        && rows
            .iter()
            .take(10)
            .filter(|r| r["Result"] == "Failed")
            .count()
            >= 2
    {
        add(
            "Medium",
            "Multiple update failures",
            "At least two failures in the last ten records".into(),
            "Successful subsequent installation",
            "Space, policy or servicing issue",
            "Updates may be outstanding.",
            "Match titles and codes against later successes. Check space and pending restart before retrying.",
            "Windows Update",
        );
    }
    for r in rows {
        let name = r["Name"].as_str().unwrap_or("Unnamed device");
        match key {
            "Volumes" => {
                if let (Some(f), Some(t)) = (r["Free"].as_f64(), r["Size"].as_f64())
                    && t > 0.0
                    && f <= t
                    && f / t * 100.0 < limit
                {
                    add(
                        if f < 1073741824.0 {
                            "Critical"
                        } else if f / t < 0.05 {
                            "High"
                        } else {
                            "Medium"
                        },
                        "Low free space",
                        format!(
                            "{} · {:.1} GiB free ({:.1}%)",
                            r["Drive"],
                            f / 1073741824.0,
                            100.0 * f / t
                        ),
                        &format!("At least {limit}% free"),
                        "Large files, app caches or update staging",
                        "Installs, updates and temporary writes may fail.",
                        "Inspect storage categories and confirm exact items with the owner. Review cleanup in Windows.",
                        "Storage Settings",
                    );
                }
            }
            "Restart" if r["Update"] == true || r["Servicing"] == true => add(
                "Low",
                "Windows restart pending",
                format!("Update {} · Servicing {}", r["Update"], r["Servicing"]),
                "No pending servicing markers",
                "An installation may need a restart",
                "Changes may remain incomplete.",
                "Save work and schedule a restart with the employee. Recheck markers afterwards.",
                "Windows Update",
            ),
            "Network"
                if r["Status"] == "Up"
                    && r["IPv4"]
                        .as_str()
                        .is_some_and(|s| s.starts_with("169.254.")) =>
            {
                add(
                    "Medium",
                    "Link-local IPv4 address",
                    format!("{} · {}", r["Adapter"], r["IPv4"]),
                    "A valid address on the intended subnet",
                    "DHCP unavailable or intentional link-local use",
                    "This adapter may lack a routed path.",
                    "Check DHCP and the cable or SSID. Compare with other active routes.",
                    "Network Connections",
                )
            }
            "Disks" if matches!(r["Health"].as_str(), Some("Warning" | "Unhealthy")) => add(
                "High",
                "Storage provider warning",
                format!("{} · {}", r["FriendlyName"], r["Health"]),
                "Healthy",
                "Device or controller fault",
                "Data loss is possible.",
                "Prioritize an approved backup and vendor diagnostics before further disk activity.",
                "Disk Management",
            ),
            "Devices" => {
                if let Some(code) = r["ConfigManagerErrorCode"].as_u64()
                    && code != 0
                {
                    let reason = match code {
                        10 => "Cannot start",
                        22 => "Disabled, possibly by policy",
                        28 => "Driver missing",
                        31 => "Driver could not load",
                        43 => "Device reported a problem",
                        _ => "Windows reported a device error",
                    };
                    add(
                        if code == 22 {
                            "Informational"
                        } else {
                            "Medium"
                        },
                        reason,
                        format!("{name} · Code {code}"),
                        "Code 0 on a required device",
                        "Hardware, policy or incompatible driver",
                        "Device functionality may be limited.",
                        "Confirm the device is required. Review its properties and approved driver source. Rescan after service.",
                        "Device Manager",
                    );
                }
            }
            "Events" if r["Count"].as_u64().unwrap_or(0) >= 3 => add(
                "Low",
                &format!("Repeated {}", event_label(r).to_lowercase()),
                format!(
                    "{} · ID {} · {} records · latest {}",
                    r["Provider"], r["ID"], r["Count"], r["Time"]
                ),
                "No recurring errors at symptom time",
                "Multiple incidents can share this provider and ID",
                "Historical signal only. Confirm user impact.",
                "Match event details and times to the complaint in Event Viewer. Compare a fresh interval after reproduction.",
                "Event Viewer",
            ),
            "Services"
                if r["State"] == "Stopped"
                    && r["StartMode"] == "Auto"
                    && r["ExitCode"]
                        .as_u64()
                        .is_some_and(|c| !matches!(c, 0 | 1077)) =>
            {
                add(
                    "Medium",
                    "Automatic service reported an error",
                    format!("{name} · exit {}", r["ExitCode"]),
                    "No failure exit code",
                    "Startup dependency or configuration",
                    "Dependent features may fail.",
                    "Verify the service is required. Check Service Control Manager events and dependencies.",
                    "Services",
                )
            }
            "Spooler" if r["State"] == "Stopped" && r["Mode"] != "Disabled" => add(
                "Low",
                "Print spooler stopped",
                "Stopped".into(),
                "Running when printing is required",
                "Manual stop or service failure",
                "Printing may be unavailable.",
                "Check policy, active jobs and event logs before starting the service.",
                "Spooler",
            ),
            "Printers" if r["WorkOffline"] == true => add(
                "Low",
                "Queue set to offline",
                name.into(),
                "Online queue when in use",
                "Offline setting or unavailable printer",
                "Jobs may wait.",
                "Check the physical printer and queue mode. Retry a test page.",
                "Printers and Scanners",
            ),
            "Capacity" if r["Health"].as_u64().is_some_and(|n| n < 70) => add(
                "Medium",
                "Reduced battery capacity",
                format!("{}% of design", r["Health"]),
                "At least 70% of rated capacity",
                "Age, use or calibration",
                "Shorter runtime is possible.",
                "Compare the battery report with observed runtime and manufacturer service guidance.",
                "Battery report",
            ),
            "Activation" if r["License"] == "Unlicensed" => add(
                "Low",
                "Unlicensed Windows record",
                format!("{name} · Unlicensed"),
                "Active edition licensed",
                "Edition mismatch or licensing service",
                "Activation may require review.",
                "Check the currently installed edition and corporate connectivity.",
                "Activation",
            ),
            "Gateway" if r["Echo"] != "Success" => add(
                "Low",
                "Gateway did not answer ICMP",
                r["Echo"].to_string(),
                "Echo reply if permitted",
                "Filtering or local link fault",
                "Path is unconfirmed.",
                "Compare DNS and HTTPS results before concluding the gateway is down.",
                "Network Connections",
            ),
            "Processes" if r["Responding"] == false => add(
                "Informational",
                "Window did not respond",
                name.into(),
                "Responsive during normal use",
                "Application busy or hung",
                "Input may be delayed.",
                "Wait and resample. Check related events before considering intervention.",
                "Task Manager",
            ),
            "Performance" => {
                for (metric, threshold) in [("cpu", limit), ("memory", 90.0)] {
                    if rows.len() >= 10
                        && rows
                            .iter()
                            .rev()
                            .take(10)
                            .all(|s| s[metric].as_f64().is_some_and(|n| n >= threshold))
                    {
                        add(
                            "Medium",
                            &format!("Sustained {metric} pressure"),
                            format!("10 consecutive readings at or above {threshold}%"),
                            "Headroom during normal use",
                            "Heavy workload or background task",
                            "Slower interaction and longer waits.",
                            "Sort Processes and identify the workload. Reproduce while sampling again.",
                            "Task Manager",
                        );
                    }
                }
            }
            _ => (),
        }
        if key == "Performance" {
            break;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn identity() {
        assert_eq!(source("user@domain"), "Unknown");
        assert_eq!(source("MicrosoftAccount"), "Microsoft account");
        assert_eq!(source("Local"), "Local account");
        assert_eq!(source("AzureAD"), "Entra account")
    }
    #[test]
    fn joins() {
        assert_eq!(membership(Some(true), Some(true)), "Hybrid joined");
        assert_eq!(membership(Some(false), Some(false)), "Workgroup");
        assert_eq!(membership(None, None), "Unknown")
    }
    #[test]
    fn space() {
        for (free, n) in [(10, 0), (9, 1), (0, 1)] {
            let f = interpret(
                "Volumes",
                &[json!({"Free":free,"Size":100})],
                "Collected",
                10.,
            );
            assert_eq!(f.len(), n);
            if free == 0 {
                assert_eq!(f[0]["severity"], "Critical")
            }
        }
    }
    #[test]
    fn incomplete() {
        assert!(interpret("Volumes", &[json!({})], "Unavailable", 10.).is_empty());
        assert_eq!(
            interpret("TPM", &[], "Access Restricted", 10.)[0]["severity"],
            "Access Restricted"
        )
    }
    #[test]
    fn network() {
        assert!(interpret("Network", &[], "Unavailable", 10.).is_empty());
        assert_eq!(
            interpret("Network", &[json!({"Status":"Down"})], "Collected", 10.).len(),
            1
        )
    }
    #[test]
    fn spikes() {
        let mut v = vec![json!({"cpu":99}); 10];
        assert_eq!(interpret("Performance", &v, "Collected", 90.).len(), 1);
        v[8] = json!({"cpu":20});
        assert!(interpret("Performance", &v, "Collected", 90.).is_empty())
    }
    #[test]
    fn groups() {
        let e = json!({"Provider":"Application Error","ID":1000,"Log":"Application"});
        let g = events(&[e.clone(), e]);
        assert_eq!(g[0]["Count"], 2);
        assert!(interpret("Events", &g, "Collected", 10.).is_empty())
    }
    #[test]
    fn policy() {
        for k in [
            "Defender",
            "Antivirus",
            "Services",
            "Battery",
            "Wireless",
            "Reliability",
        ] {
            assert!(interpret(k,&[json!({"AntivirusEnabled":false,"StartMode":"Disabled","State":"Stopped","ExitCode":1})],"Collected",10.).is_empty())
        }
    }
}
