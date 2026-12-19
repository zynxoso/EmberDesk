use crate::platform::*;
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{ffi::OsString, mem::size_of, os::windows::ffi::OsStringExt, path::PathBuf, ptr::null};
use windows_sys::Win32::{
    Foundation::*,
    System::Threading::*,
    UI::{Controls::Dialogs::*, Shell::*, WindowsAndMessaging::*},
};

const TOOLS: &str = r"System|Task Manager|Taskmgr.exe
System|Device Manager|devmgmt.msc
System|Event Viewer|eventvwr.msc
System|Computer Management|compmgmt.msc
System|Disk Management|diskmgmt.msc
System|Services|services.msc
System|System Information|msinfo32.exe
Performance|Resource Monitor|resmon.exe
Performance|Performance Monitor|perfmon.msc
Performance|Reliability Monitor|perfmon.exe|/rel
Performance|Power Options|powercfg.cpl
Performance|Storage Settings|ms-settings:storagesense
Performance|Disk Cleanup|cleanmgr.exe
Connectivity|Network Connections|ncpa.cpl
Connectivity|Wi-Fi Settings|ms-settings:network-wifi
Connectivity|VPN Settings|ms-settings:network-vpn
Connectivity|Internet Options|inetcpl.cpl
Connectivity|Remote Desktop Settings|ms-settings:remotedesktop
Connectivity|Network Settings|ms-settings:network-status
Devices|Printers and Scanners|ms-settings:printers
Devices|Sound Settings|ms-settings:sound
Devices|Microphone Privacy|ms-settings:privacy-microphone
Devices|Camera Privacy|ms-settings:privacy-webcam
Devices|Display Settings|ms-settings:display
Windows|Programs and Features|appwiz.cpl
Windows|Windows Update|ms-settings:windowsupdate
Windows|Windows Troubleshooting|ms-settings:troubleshoot
Windows|System Properties|sysdm.cpl
Windows|Environment Variables|SystemPropertiesAdvanced.exe
Windows|Activation|ms-settings:activation
Windows|Startup Settings|ms-settings:startupapps
Protection|Windows Security|windowsdefender:
Protection|Windows Firewall|firewall.cpl
Protection|Credential Manager|control.exe|/name Microsoft.CredentialManager
Protection|Local Users and Groups|lusrmgr.msc
Protection|Group Policy|gpedit.msc
Protection|Work Accounts|ms-settings:workplace";
fn target(t: &str) -> Option<String> {
    if t.contains(':') {
        return Some(t.into());
    }
    let p = system().join(t);
    p.is_file().then(|| p.to_string_lossy().into_owned())
}
pub fn tools() -> Vec<Value> {
    TOOLS
        .lines()
        .map(|l| {
            let a: Vec<_> = l.split('|').collect();
            json!([a[0], a[1], target(a[2]).is_some()])
        })
        .collect()
}
pub fn launch(name: &str) -> bool {
    for l in TOOLS.lines() {
        let a: Vec<_> = l.split('|').collect();
        if a[1] == name
            && let Some(exe) = target(a[2])
        {
            return unsafe {
                ShellExecuteW(
                    std::ptr::null_mut(),
                    null(),
                    wide(&exe).as_ptr(),
                    wide(a.get(3).unwrap_or(&"")).as_ptr(),
                    wide(&system().to_string_lossy()).as_ptr(),
                    SW_SHOW,
                ) as isize
                    > 32
            };
        }
    }
    false
}
pub const REPAIRS: &[(&str, &str, &str)] = &[
    (
        "Flush DNS",
        "Clear local DNS answers if names resolve to stale addresses. Lookups may briefly slow down. Entries rebuild on demand. No restart expected. Seconds. Recheck DNS configuration, then repeat the approved lookup.",
        "Network Profile",
    ),
    (
        "Spooler",
        "Restart the print service to recover stalled printing. This interrupts all local print queues. Warn users and save work. If start fails, inspect Services. No reboot expected. Up to one minute. Recheck service and jobs.",
        "Spooler Printers Queues",
    ),
    (
        "Verify files",
        "Run SFC /verifyonly to check protected files without replacing them. High disk use for 5–30 minutes. No rollback or restart expected. Read the console result and review CBS logs. Recheck servicing markers.",
        "Restart",
    ),
    (
        "Scan image",
        "DISM /Online /Cleanup-Image /ScanHealth checks the Windows image and records servicing status. High disk use for 5–30 minutes. No component replacement or reboot expected. Review console and DISM logs, then recheck markers.",
        "Restart",
    ),
    (
        "Battery report",
        "Generate a local HTML power history report in your EmberDesk data folder. Contains device identifiers. Delete the report to undo. Seconds, no restart. Recheck reported charge capacity and compare with the report.",
        "Battery Capacity",
    ),
];
fn command(name: &str) -> Option<(&'static str, &'static str)> {
    match name {
        "Flush DNS" => Some(("ipconfig.exe", "/flushdns")),
        "Spooler" => Some((
            r"WindowsPowerShell\v1.0\powershell.exe",
            r#"-NoLogo -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $s=[System.ServiceProcess.ServiceController]::new('Spooler'); if($s.Status -ne 'Stopped'){ $s.Stop(); $s.WaitForStatus('Stopped',[TimeSpan]::FromSeconds(25)) }; $s.Start(); $s.WaitForStatus('Running',[TimeSpan]::FromSeconds(25))""#,
        )),
        "Verify files" => Some(("sfc.exe", "/verifyonly")),
        "Scan image" => Some(("dism.exe", "/Online /Cleanup-Image /ScanHealth")),
        _ => None,
    }
}
pub fn repair(name: &str) -> String {
    let Some((_, desc, _)) = REPAIRS.iter().find(|x| x.0 == name) else {
        return "Rejected".into();
    };
    if !alert(
        &format!("{name}\n\n{desc}\n\nProceed with this operation?"),
        true,
    ) {
        return "Cancelled".into();
    }
    if name == "Battery report" {
        let file = crate::data_dir().join(format!(
            "Battery-{}.html",
            time::OffsetDateTime::now_utc().unix_timestamp()
        ));
        return match std::process::Command::new(system().join("powercfg.exe"))
            .args(["/batteryreport", "/output"])
            .arg(&file)
            .status()
        {
            Ok(s) if s.success() => {
                alert(
                    &format!("Battery report saved to {}", file.display()),
                    false,
                );
                "Report saved".into()
            }
            _ => "Battery report failed".into(),
        };
    }
    let Some((exe, args)) = command(name) else {
        return "Rejected".into();
    };
    let file = wide(&system().join(exe).to_string_lossy());
    let params = wide(args);
    let dir = wide(&system().to_string_lossy());
    let verb = wide("runas");
    let mut info = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        lpVerb: verb.as_ptr(),
        lpFile: file.as_ptr(),
        lpParameters: params.as_ptr(),
        lpDirectory: dir.as_ptr(),
        nShow: SW_SHOW,
        ..Default::default()
    };
    unsafe {
        if ShellExecuteExW(&mut info) == 0 || info.hProcess.is_null() {
            return "Launch declined or unavailable".into();
        }
        let mut code = 0;
        let ok = WaitForSingleObject(info.hProcess, INFINITE) == WAIT_OBJECT_0
            && GetExitCodeProcess(info.hProcess, &mut code) != 0;
        CloseHandle(info.hProcess);
        if ok {
            format!("Exited with code {code} · verify outcome")
        } else {
            "Outcome unknown".into()
        }
    }
}
pub fn save(ext: &str, data: &str, hwnd: isize) -> Result<&'static str, &'static str> {
    if !matches!(ext, "json" | "csv" | "html" | "pdf") {
        return Err("Unsupported format");
    }
    let mut file = [0u16; 32768];
    let f = wide(&format!("EmberDesk-report.{ext}"));
    file[..f.len()].copy_from_slice(&f);
    let filter = wide(&format!("EmberDesk (*.{ext})\0*.{ext}\0"));
    let suffix = wide(ext);
    let mut ofn = OPENFILENAMEW {
        lStructSize: size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: hwnd as HWND,
        lpstrFile: file.as_mut_ptr(),
        nMaxFile: file.len() as u32,
        lpstrFilter: filter.as_ptr(),
        lpstrDefExt: suffix.as_ptr(),
        Flags: OFN_NOCHANGEDIR | OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST,
        ..Default::default()
    };
    if unsafe { GetSaveFileNameW(&mut ofn) } == 0 {
        return Ok("Export cancelled");
    }
    let p = PathBuf::from(OsString::from_wide(
        &file[..file.iter().position(|c| *c == 0).unwrap_or(0)],
    ));
    if p.extension().and_then(|s| s.to_str()) != Some(ext) {
        return Err("Keep the selected report extension");
    }
    let bytes = if ext == "pdf" {
        STANDARD.decode(data).map_err(|_| "Invalid PDF")?
    } else {
        data.as_bytes().to_vec()
    };
    std::fs::write(p, bytes).map_err(|_| "Cannot write here. Choose a writable folder.")?;
    Ok("Report saved")
}
#[test]
fn fixed_commands() {
    assert!(command("Spooler & arbitrary").is_none());
    assert!(command("Flush DNS").is_some());
    assert!(!launch("unknown tool"))
}
