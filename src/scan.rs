use crate::platform;
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader, Read},
    process::Stdio,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

const SCRIPT: &str = include_str!("collect.ps1");
pub const QUICK: &str = "Device Identity Volumes Network Restart Join Processor Profile";
const MANUAL: &[&str] = &["Gateway", "DNS", "HTTPS", "Space"];
type Section = (&'static str, &'static str);
pub type Sink = Arc<dyn Fn(Value) + Send + Sync>;
#[derive(Clone, Default)]
pub struct Epoch(Arc<AtomicU64>);
impl Epoch {
    pub fn advance(&self) -> u64 {
        self.0.fetch_add(1, Ordering::SeqCst) + 1
    }
    pub fn live(&self, n: u64) -> bool {
        self.0.load(Ordering::SeqCst) == n
    }
}
pub fn plan(mode: &str) -> Vec<Section> {
    let mut all = SCRIPT
        .split("#@ ")
        .skip(1)
        .filter_map(|x| x.split_once('\n'))
        .map(|(n, s)| (n.trim(), s))
        .filter(|(n, _)| match mode {
            "Quick" => QUICK.split_whitespace().any(|x| x == *n),
            "Full" => !MANUAL.contains(n),
            _ => mode.split_whitespace().any(|x| x == *n),
        })
        .collect::<Vec<_>>();
    all.sort_by_key(|(n, _)| QUICK.split_whitespace().position(|x| x == *n).unwrap_or(99));
    all
}

#[derive(Clone)]
pub struct Scan {
    pub epoch: Epoch,
    pub id: u64,
    pub sink: Sink,
    pub seconds: u64,
}
impl Scan {
    fn send(&self, mut v: Value) {
        if self.epoch.live(self.id) {
            v["generation"] = self.id.into();
            (self.sink)(v)
        }
    }
    pub fn run(&self, mode: &str) {
        let jobs = plan(mode);
        self.send(json!({"plan":jobs.iter().map(|s|s.0).collect::<Vec<_>>()}));
        if mode == "Quick" && thread::available_parallelism().is_ok_and(|v| v.get() <= 4) {
            self.batches(jobs);
            self.send(json!({"done":true}));
            return;
        }
        let (a, b): (Vec<_>, Vec<_>) = jobs.into_iter().partition(|(n, _)| {
            matches!(
                *n,
                "Device"
                    | "Identity"
                    | "Processor"
                    | "Volumes"
                    | "Restart"
                    | "Board"
                    | "Memory"
                    | "Graphics"
                    | "Processes"
                    | "Throughput"
                    | "Services"
                    | "Applications"
                    | "Startup"
                    | "Updates"
                    | "Devices"
                    | "Drivers"
                    | "Events"
                    | "Activation"
                    | "Policy"
                    | "Management"
            )
        });
        thread::scope(|s| {
            s.spawn(|| self.batches(a));
            self.batches(b)
        });
        self.send(json!({"done":true}));
    }
    fn batches(&self, jobs: Vec<Section>) {
        let mut offset = 0;
        while offset < jobs.len() && self.epoch.live(self.id) {
            let mut script = format!(
                "{}\n$lookback={}\n",
                SCRIPT.split("#@ ").next().unwrap(),
                self.seconds.clamp(1, 2592000)
            );
            let mut len = 0;
            for (name, body) in &jobs[offset..] {
                if script.len() + body.len() > 11000 {
                    break;
                }
                script.push_str(&format!("query '{name}' {{\n{body}\n}}\n"));
                len += 1;
            }
            if len == 0 {
                self.fail(jobs[offset].0, "Oversized query");
                offset += 1;
                continue;
            }
            let mut n = 0;
            let reason = self.batch(&script, &jobs[offset..offset + len], &mut n);
            offset += n;
            if n < len {
                if n == 0 && reason != "Timed out" {
                    for j in &jobs[offset..offset + len] {
                        self.fail(j.0, reason)
                    }
                    offset += len
                } else {
                    self.fail(jobs[offset].0, reason);
                    offset += 1
                }
            }
        }
    }
    fn fail(&self, k: &str, r: &str) {
        self.send(json!({"key":k,"state":"Unavailable","rows":[],"reason":r}))
    }
    fn batch(&self, script: &str, jobs: &[Section], n: &mut usize) -> &'static str {
        let encoded = STANDARD.encode(
            script
                .encode_utf16()
                .flat_map(u16::to_le_bytes)
                .collect::<Vec<_>>(),
        );
        let Ok(mut child) = platform::powershell()
            .args(["-EncodedCommand", &encoded])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
        else {
            return "PowerShell could not start";
        };
        let output = child.stdout.take().unwrap();
        let (tx, rx) = mpsc::sync_channel(3);
        thread::spawn(move || {
            let mut reader = BufReader::new(output);
            loop {
                let mut buf = Vec::new();
                if !matches!(reader.by_ref().take(4_194_304).read_until(b'\n',&mut buf),Ok(n) if n>0 && n<4_194_304)
                {
                    break;
                }
                if let Ok(v) = serde_json::from_slice::<Value>(&buf)
                    && tx.send(v).is_err()
                {
                    break;
                }
            }
        });
        let mut since = Instant::now();
        let reason = loop {
            if *n >= jobs.len() || !self.epoch.live(self.id) {
                break "Stopped";
            }
            let key = jobs[*n].0;
            if since.elapsed() > Duration::from_secs(if key == "Space" { 60 } else { 20 }) {
                break "Timed out";
            }
            match rx.recv_timeout(Duration::from_millis(75)) {
                Ok(mut v) if v["key"] == key && v["rows"].is_array() => {
                    if v.get("reason").is_some() {
                        v["reason"] = json!("Provider returned an error")
                    }
                    self.send(v);
                    *n += 1;
                    since = Instant::now();
                }
                Ok(v) if v["start"] == key => self.send(v),
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    break "No response from Windows provider";
                }
                _ => (),
            }
        };
        let _ = child.kill();
        let _ = child.wait();
        reason
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn allowlist() {
        assert!(plan("arbitrary").is_empty());
        assert_eq!(plan("Quick").len(), 8);
        assert!(plan("Full").iter().all(|j| !MANUAL.contains(&j.0)))
    }
    #[test]
    fn cancellation() {
        let e = Epoch::default();
        let n = e.advance();
        let other = e.clone();
        other.advance();
        assert!(!e.live(n))
    }
    #[test]
    fn concurrent_handover_drops_late_callbacks() {
        let epoch = Epoch::default();
        let (tx, rx) = mpsc::channel();
        let mut current = Scan {
            epoch: epoch.clone(),
            id: epoch.advance(),
            seconds: 60,
            sink: Arc::new(move |v| tx.send(v).unwrap()),
        };
        let stale = current.clone();
        current.id = epoch.advance();
        thread::scope(|s| {
            s.spawn(|| stale.send(json!({"key":"old"})));
            s.spawn(|| current.send(json!({"key":"new"})));
        });
        assert_eq!(rx.try_recv().unwrap()["key"], "new");
        assert!(rx.try_recv().is_err());
    }
    #[test]
    fn timeout_does_not_invent_a_successful_result() {
        let epoch = Epoch::default();
        let (tx, rx) = mpsc::channel();
        let scan = Scan {
            epoch: epoch.clone(),
            id: epoch.advance(),
            seconds: 60,
            sink: Arc::new(move |v| tx.send(v).unwrap()),
        };
        scan.fail("Device", "Timed out");
        let result = rx.recv().unwrap();
        assert_eq!(result["state"], "Unavailable");
        assert_eq!(result["rows"], json!([]));
    }
    #[test]
    #[ignore = "Local Windows read-only provider smoke test"]
    fn live() {
        let start = Instant::now();
        let e = Epoch::default();
        let s = Scan {
            epoch: e.clone(),
            id: e.advance(),
            seconds: 86400,
            sink: Arc::new(move |v| {
                if let Some(k) = v["key"].as_str() {
                    println!(
                        "{:.2} {k} {} {}",
                        start.elapsed().as_secs_f32(),
                        v["state"],
                        v["rows"].as_array().unwrap().len()
                    );
                }
            }),
        };
        s.run(&std::env::var("EMBER_CHECK").unwrap_or("Quick".into()));
    }
}
