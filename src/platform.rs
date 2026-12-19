use serde_json::{Value, json};
use std::{
    mem::size_of, os::windows::process::CommandExt, path::PathBuf, process::Command, ptr::null_mut,
};
use windows_sys::Win32::{
    Foundation::*,
    Security::*,
    System::{SystemInformation::*, Threading::*},
    UI::WindowsAndMessaging::*,
};

pub fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
pub fn system() -> PathBuf {
    let mut buf = [0u16; 512];
    let n = unsafe { GetSystemDirectoryW(buf.as_mut_ptr(), 512) };
    assert!((1..512).contains(&n));
    String::from_utf16_lossy(&buf[..n as usize]).into()
}
pub fn powershell() -> Command {
    let mut c = Command::new(system().join(r"WindowsPowerShell\v1.0\powershell.exe"));
    c.current_dir(system()).creation_flags(0x08000000).args([
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
    ]);
    c.env(
        "PSModulePath",
        format!(
            "{};{}",
            system().join(r"WindowsPowerShell\v1.0\Modules").display(),
            system()
                .parent()
                .unwrap()
                .parent()
                .unwrap()
                .join(r"Program Files\WindowsPowerShell\Modules")
                .display()
        ),
    );
    c
}
pub fn elevated() -> Option<bool> {
    unsafe {
        let mut token = null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return None;
        }
        let mut e = TOKEN_ELEVATION::default();
        let mut len = 0;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            (&raw mut e).cast(),
            size_of::<TOKEN_ELEVATION>() as u32,
            &mut len,
        );
        CloseHandle(token);
        (ok != 0).then_some(e.TokenIsElevated != 0)
    }
}
pub fn alert(msg: &str, ask: bool) -> bool {
    unsafe {
        MessageBoxW(
            null_mut(),
            wide(msg).as_ptr(),
            wide("EmberDesk").as_ptr(),
            MB_SETFOREGROUND
                | if ask {
                    MB_ICONWARNING | MB_YESNO | MB_DEFBUTTON2
                } else {
                    MB_ICONINFORMATION
                },
        ) == IDYES
    }
}
pub fn remote() -> bool {
    unsafe { GetSystemMetrics(SM_REMOTESESSION) != 0 }
}
fn ticks(t: FILETIME) -> u64 {
    ((t.dwHighDateTime as u64) << 32) + t.dwLowDateTime as u64
}
pub fn sample(prev: &mut Option<(u64, u64)>) -> Value {
    let (mut i, mut k, mut u) = Default::default();
    let mut m = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    let mut cpu = None;
    unsafe {
        if GetSystemTimes(&mut i, &mut k, &mut u) != 0 {
            let total = ticks(k) + ticks(u);
            if let Some((last, idle)) = prev.replace((total, ticks(i)))
                && total > last
            {
                cpu = Some(100 - (100 * ticks(i).saturating_sub(idle) / (total - last)).min(100));
            }
        }
        let ok = GlobalMemoryStatusEx(&mut m) != 0;
        json!({"cpu":cpu,"memory":ok.then_some(m.dwMemoryLoad),"total":ok.then_some(m.ullTotalPhys),"available":ok.then_some(m.ullAvailPhys),"uptime":GetTickCount64()})
    }
}

// Low-latency fallback while CIM initializes. Only display registry-backed fields.
fn machine_string(path: &str, name: &str) -> Option<String> {
    use windows_sys::Win32::System::Registry::*;
    let mut buf = [0u16; 512];
    let mut bytes = (buf.len() * 2) as u32;
    let result = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            wide(path).as_ptr(),
            wide(name).as_ptr(),
            RRF_RT_REG_SZ,
            null_mut(),
            buf.as_mut_ptr().cast(),
            &mut bytes,
        )
    };
    if result != ERROR_SUCCESS {
        return None;
    }
    Some(
        String::from_utf16_lossy(&buf[..buf.iter().position(|&v| v == 0)?])
            .trim()
            .to_owned(),
    )
}
pub fn baseline() -> Value {
    let bios = r"HARDWARE\DESCRIPTION\System\BIOS";
    let win = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
    let build = machine_string(win, "CurrentBuildNumber");
    let edition = machine_string(win, "EditionID");
    let os = build.as_ref().and_then(|b| b.parse::<u32>().ok()).map(|b| {
        format!(
            "Windows {} {}",
            if b >= 22000 { "11" } else { "10" },
            edition.unwrap_or_default()
        )
    });
    let path = system();
    let drive = path
        .components()
        .next()
        .unwrap()
        .as_os_str()
        .to_string_lossy();
    let (mut capacity, mut free) = (0, 0);
    let disk = unsafe {
        windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(
            wide(&format!("{drive}\\")).as_ptr(),
            null_mut(),
            &mut capacity,
            &mut free,
        )
    } != 0;
    json!({"Model":machine_string(bios,"SystemProductName"),"Manufacturer":machine_string(bios,"SystemManufacturer"),"Build":build,"Windows":os,"Processor":machine_string(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0","ProcessorNameString"),"Drive":drive,"Size":disk.then_some(capacity),"Free":disk.then_some(free)})
}
