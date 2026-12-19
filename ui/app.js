"use strict";
const $ = (q) => document.querySelector(q),
  $$ = (q) => [...document.querySelectorAll(q)],
  main = $("main"),
  side = $("aside"),
  dialog = $("dialog");
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const send = (op, arg = "", data = "", extra = {}) =>
  window.ipc.postMessage(JSON.stringify({ op, arg, data, ...extra }));
const groups = {
  Overview: ["Dashboard", "All Findings", "Troubleshoot", "Scan History"],
  Computer: [
    "System Information",
    "Hardware",
    "User and Domain",
    "Performance",
    "Processes",
    "Storage",
    "Battery and Power",
  ],
  Connectivity: ["Network", "Wi-Fi", "VPN", "Printers", "Peripherals"],
  Windows: [
    "Windows Health",
    "Updates",
    "Drivers",
    "Services",
    "Applications",
    "Startup",
    "Event Logs",
    "Security Status",
  ],
  Utilities: ["Repair Center", "IT Toolbox", "Reports", "Settings"],
};
const pages = Object.values(groups).flat(),
  icons =
    "layout-dashboard triangle-alert stethoscope history monitor cpu user-round activity layers hard-drive battery-charging network wifi key-round printer usb shield-check refresh-cw circuit-board settings-2 boxes power scroll-text shield wrench toolbox file-text settings".split(
      " ",
    );
const names = [
  "Device Processor Restart",
  "Device Processor Board Memory Graphics Peripherals TPM SecureBoot",
  "Identity Join Device Policy Management",
  "Throughput Processes Startup",
  "Processes",
  "Volumes Disks Reliability Encryption",
  "Battery Capacity Power",
  "Network Profile Counters Proxy",
  "Wireless Network",
  "VPN Proxy",
  "Spooler Printers Queues",
  "Peripherals",
  "Device Restart Activation Clock Recovery Events",
  "Updates Restart",
  "Devices Drivers",
  "Services",
  "Applications",
  "Startup",
  "Events",
  "Antivirus Defender Firewall Encryption SecureBoot TPM Security Updates",
];
const modules = Object.fromEntries(
  names.map((s, i) => [pages[i + 4], s.split(" ")]),
);
const hints = {
  Network:
    "Link → IP and DHCP → gateway → DNS → HTTPS → affected application. A connected adapter alone does not prove internet access.",
  Performance:
    "CPU and memory are sampled every two seconds. Disk, network and page reads are snapshots. Compare repeated measurements during the slowdown.",
  Processes:
    "CPU is normalized by logical processor count. Private MiB measures resident private memory. Blank response means no main window was sampled.",
  Storage:
    "Capacities use binary units. Folder analysis is optional, counts logical bytes, skips links and may be partial.",
  "Event Logs":
    "Critical and error events grouped by log, provider and ID. Up to 1,000 per log per query. Confirm timestamps against the complaint.",
  "Battery and Power":
    "Health is full charge capacity divided by design capacity. Firmware estimates vary. Status 1 means discharging, 2 AC available, 3 charged, 6–9 charging.",
  "User and Domain":
    "Interactive shows the console account reported by Windows. Profile, groups, registration and account source belong to this process. MDM provider visibility alone does not prove enrollment.",
  "Security Status":
    "Review the managed provider before interpreting Defender. A policy key alone cannot confirm compliance. UAC 1 means enabled.",
  Updates:
    "Local update history only. Check Windows Update for current availability and later successful retries.",
  Drivers:
    "Inspect current device codes before replacing drivers. Code 22 may be intentional. Signed driver inventory is separate.",
  Services:
    "Automatic services can stop by design. Review exit codes and dependencies before intervening.",
  "Wi-Fi":
    "Windows may require location permission for WLAN details. Radio and policy restrictions can hide results.",
  VPN: "Windows user VPN profiles only. Check third-party clients separately.",
  "Windows Health":
    "Review restart markers and licensing. File and component checks are available in Repair Center.",
  Applications:
    "Uninstall registry inventory. Packaged apps and portable tools may be absent.",
  Startup:
    "Startup registrations do not prove that an application actually launched.",
};
const toolsByPage = {
  "System Information": "System Information",
  Hardware: "Device Manager",
  "User and Domain": "Work Accounts",
  Performance: "Resource Monitor",
  Processes: "Task Manager",
  Storage: "Storage Settings",
  "Battery and Power": "Power Options",
  Network: "Network Connections",
  "Wi-Fi": "Wi-Fi Settings",
  VPN: "VPN Settings",
  Printers: "Printers and Scanners",
  Peripherals: "Device Manager",
  "Windows Health": "Windows Troubleshooting",
  Updates: "Windows Update",
  Drivers: "Device Manager",
  Services: "Services",
  Applications: "Programs and Features",
  Startup: "Startup Settings",
  "Event Logs": "Event Viewer",
  "Security Status": "Windows Security",
};
function stored(k, def) {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? def;
  } catch {
    return def;
  }
}
const prefs = {
  theme: "dark",
  density: "normal",
  space: 10,
  cpu: 90,
  history: true,
  favorites: [],
  folded: [],
  rail: innerWidth < 880,
  ...stored("preferences", {}),
};
let info = {},
  page = "Dashboard",
  tabs = [page],
  cache = {},
  samples = [],
  scan = null,
  archive = stored("archive", []),
  actions = stored("actions", []),
  session = [],
  membership = "Unknown",
  filter = "",
  sorts = {},
  selected = null,
  issueFilter = "",
  flow = null,
  notes = "",
  symptom = "",
  verification = "",
  redact = true,
  reportMode = "Technician",
  repair = null,
  lastScan = null,
  latestSuccess = "",
  interval = "24",
  from = "",
  to = "",
  inspectText = "",
  toastTimer,
  stall = 0;
const savePrefs = () => {
  actions.length = Math.min(50, actions.length);
  localStorage.setItem("preferences", JSON.stringify(prefs));
  if (prefs.history) {
    localStorage.setItem("archive", JSON.stringify(archive.slice(0, 50)));
    localStorage.setItem("actions", JSON.stringify(actions.slice(0, 50)));
  }
};
const rows = (k) => cache[k]?.rows || [],
  one = (k) => rows(k)[0] || {},
  time = (n) =>
    new Date(n).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  stamp = (n) => new Date(n).toLocaleString(),
  size = (n) =>
    n == null
      ? "Unknown"
      : n >= 1073741824
        ? (n / 1073741824).toFixed(1) + " GiB"
        : (n / 1048576).toFixed(1) + " MiB",
  pc = (n) => (n == null ? "—" : n + "%"),
  yes = (b, y = "Yes", n = "No") => (b == null ? "Unknown" : b ? y : n);
const ico = (n, c = "") =>
  `<svg aria-hidden="true" class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${info.icons?.[n] || ""}</svg>`;
const btn = (op, label, icon = "", cls = "", title = label) =>
  `<button class="${cls}" data-do="${esc(op)}" title="${esc(title)}" aria-label="${esc(title)}">${icon ? ico(icon) : ""}${label ? `<span class="ell">${esc(label)}</span>` : ""}</button>`;
const ib = (op, i, t) => btn(op, "", i, "ico", t),
  go = (p, t = p, i = "") => btn("page:" + p, t, i, "border");
const tag = (t, c = "", i = "") =>
  `<span class="tag ${c}">${i ? ico(i) : ""}${esc(t)}</span>`;
const label = (t, v) =>
  `<dt>${esc(t)}</dt><dd>${esc(v == null || v === "" ? "Unknown" : v)}</dd>`;
const panel = (t, i, body, right = "") =>
  `<section class="card"><div class="cap row">${ico(i)}<h2>${esc(t)}</h2><div class="space"></div>${right}</div>${body}</section>`;
const head = (right = "") =>
  `<div class="head row"><h1>${esc(page)}</h1><div class="space"></div>${right}</div>`;
const empty = (t, d = "", i = "circle-help") =>
  `<div class="empty">${ico(i)}<h3>${esc(t)}</h3><p>${esc(d)}</p></div>`;
const track = (n, c = "") =>
  `<div class="track" style="--chart:${c || "var(--ember)"}"><i style="width:${Math.max(0, Math.min(100, n || 0))}%"></i></div>`;
const search = (ph = "Filter results") =>
  `<input id="filter" type="search" placeholder="${ph}" aria-label="${ph}" value="${esc(filter)}">`;
function toast(t) {
  $("#toast").textContent = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 4400);
}
function theme() {
  document.body.className = [
    prefs.theme,
    prefs.density,
    prefs.rail ? "rail" : "",
    prefs.solid ||
    info.remote ||
    matchMedia("(prefers-reduced-transparency: reduce)").matches
      ? "solid"
      : "",
    prefs.still ? "motionless" : "",
  ].join(" ");
}
function renderChrome() {
  theme();
  $("header").innerHTML =
    `<div class="brand"><img src="/icon.png" draggable="false" alt="">EmberDesk</div><div class="host ell">${esc(info.computer)}</div><div class="tabs">${tabs.map((t) => `<div class="tab ${page === t ? "active" : ""}">${btn("page:" + t, t)}${t === "Dashboard" ? "" : ib("drop:" + t, "x", "Close " + t)}</div>`).join("")}</div>${ib("theme", prefs.theme === "dark" ? "sun" : "moon", "Switch theme")}<div class="windows row">${ib("min", "minus", "Minimize")}${ib("max", "square", "Maximize or restore")}${btn("close", "", "x", "close", "Close")}</div>`;
  $("#bar").innerHTML =
    ib("rail", "panel-left", "Toggle navigation · Ctrl+B") +
    `<button class="search" data-do="search" aria-label="Search commands">${ico("search")}<span class="ell">Search commands and tools</span><kbd>Ctrl K</kbd></button>` +
    btn("quick", "Quick Scan", "scan-line", "border") +
    btn("full", "Full Scan", "play", "primary") +
    ib("refresh", "refresh-cw", "Refresh current workspace · F5") +
    '<div class="line"></div>' +
    btn("page:Troubleshoot", "Troubleshoot", "stethoscope", "opt") +
    '<div class="space"></div>' +
    btn("page:Repair Center", "Actions", "wrench", "opt") +
    btn("page:Reports", "Export", "download", "border");
  nav();
  renderStatus();
}
function nav() {
  const top = $("nav").scrollTop;
  $("nav").innerHTML = Object.entries(groups)
    .map(([g, items]) => {
      const folded = !prefs.rail && prefs.folded.includes(g);
      return (
        `<button class="group" data-do="fold:${g}"><span>${g}</span>${ico(folded ? "chevron-right" : "chevron-down")}</button>` +
        (folded
          ? ""
          : items
              .map(
                (p) =>
                  `<button title="${p}" aria-label="${p}" data-do="page:${p}" class="${p === page ? "selected" : ""}">${ico(icons[pages.indexOf(p)])}<span>${p}</span>${p === "All Findings" ? '<span class="count">' + findings().length + "</span>" : ""}</button>`,
              )
              .join(""))
      );
    })
    .join("");
  $("nav").scrollTop = top;
}
function renderStatus() {
  const s = scan || lastScan;
  $("footer").innerHTML =
    (scan
      ? ico("loader-circle", "spin orange") +
        `<span class="ell">${esc(scan.active.join(" · ") || "Starting")} </span>${track((scan.done.length * 100) / scan.plan.length)}${btn("cancel", "Cancel", "x")}`
      : ico("activity") + `<span>${s?.state || "Ready"}</span>`) +
    (s
      ? `<span>${s.done.length}/${s.plan.length} checks</span><span class="opt">${(((s.end || Date.now()) - s.start) / 1000) | 0}s</span>`
      : "") +
    `<div class="space"></div>${repair ? "<span>Verifying action</span>" : ""}<span class="extra">${lastScan ? "Refreshed " + time(lastScan.end) : ""}</span>${ico("shield")}${yes(info.elevated, "Elevated", "Not elevated")} <span class="opt">v${esc(info.version)}</span>`;
}
let queued = null;
function navigate(p, auto = true) {
  if (!pages.includes(p)) return;
  if (!tabs.includes(p)) {
    if (tabs.length >= 4) tabs.splice(1, 1);
    tabs.push(p);
  }
  page = p;
  queued = null;
  filter = "";
  side.hidden = true;
  selected = null;
  main.scrollTop = 0;
  renderChrome();
  render();
  main.focus({ preventScroll: true });
  if (auto && modules[p]) {
    const need = modules[p].filter((k) => !cache[k] && !scan?.plan.includes(k));
    if (need.length && !scan) begin(need.join(" "), p);
    else if (need.length)
      queued = () => {
        const missing = modules[p].filter((k) => !cache[k]);
        if (missing.length) begin(missing.join(" "), p);
      };
  }
}
function begin(mode, label = mode) {
  if (scan) {
    toast("A scan is running. Cancel it first or wait for completion.");
    return;
  }
  if (!mode) return;
  side.hidden = true;
  selected = null;
  scan = {
    label,
    start: Date.now(),
    plan: [],
    done: [],
    active: [],
    failed: [],
    restricted: [],
    na: [],
  };
  send("scan", mode, "", {
    space: +prefs.space,
    cpu: +prefs.cpu,
    seconds: 2592000,
  });
  renderStatus();
  refreshView();
}
function finish(cancel = false) {
  if (!scan) return;
  const s = scan;
  scan = null;
  s.end = Date.now();
  s.state = cancel
    ? "Cancelled"
    : s.failed.length || s.restricted.length
      ? "Partial coverage"
      : "Scan complete";
  if (!cancel && !s.failed.length && !s.restricted.length)
    latestSuccess = stamp(s.end);
  lastScan = s;
  const continuation = queued;
  queued = null;
  session.unshift(s);
  session.length = Math.min(session.length, 50);
  if (prefs.history) {
    archive.unshift(s);
    archive.length = Math.min(50, archive.length);
    savePrefs();
  }
  if (repair?.outcome && !repair.waiting) {
    const result = cancel ? "Verification cancelled" : snapshot(repair.keys);
    actions.unshift({
      at: s.end,
      action: repair.name,
      outcome: repair.outcome,
      before: repair.before,
      after: result,
    });
    repair = null;
    savePrefs();
    toast("Review before and after in Repair Center");
  }
  if (repair?.waiting) {
    repair.waiting = false;
    begin(repair.keys, "Verify " + repair.name);
  }
  nav();
  renderStatus();
  refreshView();
  if (!cancel && !scan && continuation) continuation();
}
const snapshot = (keys) =>
  keys
    .split(" ")
    .map(
      (k) =>
        k +
        " · " +
        (cache[k]?.state || "Not scanned") +
        " · " +
        rows(k).length +
        " records · " +
        (cache[k]?.issues.length ?? 0) +
        " flags" +
        (k === "Spooler" ? " · " + (one(k).State || "Unknown") : "") +
        (k === "Restart" ? " · " + restart() : "") +
        (k === "Profile" ? " · " + (one(k).IPv4 || "Unknown") : "") +
        (k === "Capacity" ? " · " + pc(one(k).Health) : ""),
    )
    .join("\n");
function receive(v) {
  if (v.init) {
    info = v;
    renderChrome();
    render();
    begin("Quick");
    send("sample", "", "", { cpu: +prefs.cpu });
    setInterval(() => {
      if (!document.hidden) send("sample", "", "", { cpu: +prefs.cpu });
    }, 2000);
    return;
  }
  if (v.notice) {
    toast(v.notice);
    return;
  }
  if (v.membership) {
    membership = v.membership;
    if (["Dashboard", "User and Domain"].includes(page)) refreshView();
    return;
  }
  if (v.outcome && repair) {
    repair.outcome = v.outcome;
    if (/Cancelled|declined|Rejected/.test(v.outcome)) {
      actions.unshift({
        at: Date.now(),
        action: repair.name,
        outcome: v.outcome,
        before: repair.before,
        after: "No change requested",
      });
      repair = null;
      savePrefs();
      renderStatus();
      render();
      return;
    }
    if (scan) repair.waiting = true;
    else begin(repair.keys, "Verify " + repair.name);
    return;
  }
  if (v.sample) {
    samples.push(v.sample);
    if (samples.length > 90) samples.shift();
    const changed = (cache.Performance?.issues.length || 0) !== v.issues.length;
    cache.Performance = {
      rows: [v.sample],
      at: Date.now(),
      state: "Sampled",
      issues: v.issues,
    };
    if ($("#stats") && !$("#stats").contains(document.activeElement))
      $("#stats").innerHTML = stats();
    if ($("#charts")) $("#charts").innerHTML = charts();
    if (changed) {
      nav();
      refreshView();
    }
    return;
  }
  if (!scan) return;
  if (v.plan) {
    scan.plan = v.plan;
    refreshView();
  }
  if (v.start) scan.active.push(v.start);
  if (v.key) {
    v.at = Date.now();
    cache[v.key] = v;
    scan.done.push(v.key);
    scan.active = scan.active.filter((x) => x !== v.key);
    if (v.state === "Access Restricted") scan.restricted.push(v.key);
    else if (v.state === "Not Applicable") scan.na.push(v.key);
    else if (v.state !== "Collected") scan.failed.push(v.key);
    if (v.key === "Device" || v.key === "Join")
      send(
        "join",
        String(one("Device").Domain),
        String(one("Join").AzureAdJoined),
      );
    if (v.key === "Device" && !info.deviceMs) info.deviceMs = v.elapsed;
    nav();
    if (
      modules[page]?.includes(v.key) ||
      [
        "Dashboard",
        "All Findings",
        "Troubleshoot",
        "Scan History",
        "Reports",
        "Repair Center",
      ].includes(page)
    )
      refreshView();
  }
  if (v.done) finish();
  else renderStatus();
}
function refreshView() {
  if (
    main.contains(document.activeElement) &&
    document.activeElement.matches("input,select,textarea")
  )
    return;
  const top = main.scrollTop;
  const pos = $$(".tablebox").map((x) => [x.scrollTop, x.scrollLeft]);
  render();
  main.scrollTop = top;
  $$(".tablebox").forEach((x, i) => {
    if (pos[i]) x.scrollTo(pos[i][1], pos[i][0]);
  });
}
const rank = [
  "Critical",
  "High",
  "Medium",
  "Low",
  "Access Restricted",
  "Informational",
];
function findings() {
  return Object.values(cache)
    .flatMap((c) => c.issues.map((f) => ({ ...f, at: c.at })))
    .sort((a, b) => rank.indexOf(a.severity) - rank.indexOf(b.severity));
}
const sev = (f) =>
  tag(
    f.severity,
    ["bad", "bad", "warn", "blue", "", ""][rank.indexOf(f.severity)],
    f.severity === "Access Restricted" ? "lock-keyhole" : "circle-alert",
  );
function issues(list, limit = 100) {
  return list.length
    ? list
        .slice(0, limit)
        .map(
          (f) =>
            `<button data-do="issue:${f.id}" class="find ${selected === f.id ? "active" : ""}">${sev(f)}<div style="min-width:0;flex:1"><strong class="ell">${esc(f.title)}</strong><small class="ell">${esc(f.method + "  ·  " + f.observed)}</small></div>${ico("chevron-right", "dim")}</button>`,
        )
        .join("")
    : empty(
        scan ? "Checking this computer" : "No matching findings",
        scan
          ? "Results will appear as checks finish."
          : "Only completed checks with evidence can produce findings.",
        scan ? "loader-circle" : "circle-check",
      );
}
const activeNet = () =>
  rows("Network").find((x) => x.Status === "Up" && x.Gateway) ||
  rows("Network").find((x) => x.Status === "Up") ||
  {};
const restart = () => {
  const r = one("Restart");
  return r.Update || r.Servicing
    ? "Pending"
    : r.Update === false && r.Servicing === false
      ? "No marker"
      : "Unknown";
};
const uptime = () => {
  if (!samples.length) return "Reading…";
  let h = (samples.at(-1)?.uptime || 0) / 3600000;
  return (
    Math.floor(h / 24) +
    "d " +
    Math.floor(h % 24) +
    "h " +
    Math.floor((h * 60) % 60) +
    "m"
  );
};
function spark(k, big = false) {
  const v = samples.map((s) => s[k]).filter((x) => x != null);
  if (v.length < 2) return "";
  let pts = v
    .map((x, i) => `${(100 * i) / (v.length - 1)},${100 - x}`)
    .join(" ");
  return `<svg class="${big ? "chart" : "spark"}" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,100 ${pts} 100,100" fill="var(--chart)" opacity=".1"/><polyline points="${pts}" stroke="var(--chart)" fill="none" stroke-width="1.7" vector-effect="non-scaling-stroke"/></svg>`;
}
function stats() {
  const m = samples.at(-1) || {},
    d = rows("Volumes").find((v) => v.System) || info.baseline || {},
    net = activeNet(),
    profile = rows("Profile").find((r) => r.InterfaceAlias === net.Adapter),
    online = profile && [profile.IPv4, profile.IPv6].includes("Internet");
  const metric = (p, i, t, v, h, c, g = "") =>
    `<button class="stat" data-do="page:${p}" style="--chart:var(--${c})"><div class="stathead">${ico(i)}${t}</div><div class="num ell ${v.length > 6 ? "text" : ""}">${esc(v)}</div>${g}<div class="ell dim" title="${esc(h)}">${esc(h)}</div></button>`;
  return (
    metric(
      "Performance",
      "cpu",
      "CPU usage",
      pc(m.cpu),
      one("Processor").Name || info.baseline?.Processor || "Processor load",
      "ember",
      spark("cpu"),
    ) +
    metric(
      "Performance",
      "memory-stick",
      "Memory",
      pc(m.memory),
      size(m.available) + " free of " + size(m.total),
      "blue",
      spark("memory"),
    ) +
    metric(
      "Storage",
      "hard-drive",
      "System drive " + (d.Drive || ""),
      d.Size ? pc(Math.round(100 * (1 - d.Free / d.Size))) : "—",
      size(d.Free) + " free of " + size(d.Size),
      "warn",
      d.Size ? track(100 - (100 * d.Free) / d.Size, "var(--warn)") : "",
    ) +
    metric(
      "Network",
      "network",
      "Network",
      online
        ? "Internet"
        : net.Adapter
          ? "Link up"
          : rows("Network").length
            ? "Offline"
            : "Unknown",
      [net.Adapter, net.IPv4].filter(Boolean).join(" · ") ||
        "No active IPv4 link",
      online ? "ok" : "dim",
    )
  );
}
function dashboard() {
  const d = { ...info.baseline, ...one("Device") },
    id = one("Identity"),
    j = one("Join"),
    f = findings(),
    s = scan || lastScan,
    same =
      d.Interactive &&
      d.Interactive.toLowerCase() === id.Process?.toLowerCase();
  return (
    head(
      btn("copy", "Copy summary", "copy", "border") +
        go("IT Toolbox", "Windows tools", "toolbox"),
    ) +
    `<div class="stack"><div class="stats" id="stats">${stats()}</div><div class="cols"><div class="stack">${panel("Priority findings", "triangle-alert", issues(f, 5), btn("page:All Findings", "View all (" + f.length + ")", "arrow-up-right"))}
 ${panel("Scan activity", "scan-line", `<div class="pad stack small"><div class="row"><strong>${esc(s?.label || "Quick")} ${["Quick", "Full"].includes(s?.label) ? "scan" : ""}</strong><div class="space"></div>${tag(scan ? "Scanning" : s?.state || "Starting", scan ? "blue" : s?.state === "Scan complete" ? "ok" : "warn", scan ? "loader-circle" : "info")}</div>${track(s?.plan.length ? (s.done.length * 100) / s.plan.length : 0, scan ? "var(--ember)" : "var(--blue)")}<div class="row wrap dim"><span>${s?.done.length || 0} of ${s?.plan.length || 0} completed</span> · ${s?.failed.length || 0} unavailable · ${s?.restricted.length || 0} restricted</div><small>${scan ? esc(scan.active.join(" · ")) : "Last successful scan · " + esc(latestSuccess || "None this session")}</small></div>`, btn("page:Scan History", "History", "history"))}
 <div class="row wrap">${go("Troubleshoot", "Troubleshoot an issue", "stethoscope")}${go("Repair Center", "Repair Center", "wrench")}</div></div>
 <div class="stack">${panel("Device", "monitor", `<div class="row device"><div class="symbol">${ico("laptop")}</div><div style="min-width:0"><h2 class="ell select">${esc(info.computer)}</h2><div class="dim ell select">${esc([d.Manufacturer, d.Model].filter(Boolean).join(" ") || "Reading device…")}</div></div></div><dl>${label("Windows", d.Windows)}${label("Build", d.Build)}${label("Serial", d.Serial)}${label("Uptime", uptime())}${label("Last boot", d.Boot)}${label("Restart", restart())}</dl>`, ib("page:System Information", "arrow-up-right", "System Information"))}
 ${panel("User and domain", "user-round", `<dl>${label("Console user", d.Interactive)}${!same ? label("Process", id.Process) : ""}${label(same ? "Account" : "Process account", id.Account)}${label("Join", membership)}${label(d.Domain ? "Domain" : "Workgroup", d.Organization)}${label("Entra joined", yes(j.AzureAdJoined))}${label("Process user", yes(id.Administrator, "Local administrator", "Standard user"))}${label("Application", yes(info.elevated, "Elevated", "Not elevated"))}</dl>`, ib("page:User and Domain", "arrow-up-right", "User and Domain"))}</div></div></div>`
  );
}
function charts() {
  return ["cpu", "memory"]
    .map((k, i) =>
      panel(
        (i ? "Memory" : "CPU") + " · " + pc(samples.at(-1)?.[k]),
        i ? "memory-stick" : "cpu",
        `<div class="pad" style="--chart:var(--${i ? "blue" : "ember"})">${spark(k, true) || "Collecting samples…"}<small>0–100% · ${samples.length} session samples</small></div>`,
      ),
    )
    .join("");
}

const workflows = [
  [
    "My computer is slow",
    "Performance Processes Throughput Volumes Startup Events",
    "When does the slowdown start?",
    "Compare CPU and memory over 20 seconds. Sort Processes by usage. Check disk headroom and recent launches.",
    "Task Manager",
    "gauge",
  ],
  [
    "My internet is not working",
    "Network Profile Proxy Counters",
    "One site or all applications?",
    "Check link and IP, then run the optional path test. If HTTPS works, inspect the affected app and proxy.",
    "Network Settings",
    "globe",
  ],
  [
    "I cannot connect to Wi-Fi",
    "Wireless Network Profile",
    "Does another device join the same network?",
    "Compare signal, radio and SSID. Confirm the intended network and DHCP address.",
    "Wi-Fi Settings",
    "wifi",
  ],
  [
    "I cannot print",
    "Printers Queues Spooler Events",
    "Which queue and which application?",
    "Confirm the default printer and offline mode. Check jobs before touching the spooler.",
    "Printers and Scanners",
    "printer",
  ],
  [
    "My computer keeps freezing",
    "Performance Processes Throughput Events Disks",
    "Is the entire desktop frozen?",
    "Look for unresponsive windows and storage errors at the same time. Compare paging during reproduction.",
    "Reliability Monitor",
    "monitor",
  ],
  [
    "My application keeps crashing",
    "Events Applications Processes",
    "Which application and version?",
    "Match the crash time to Application Error and check the installed version. Try an approved update or repair.",
    "Event Viewer",
    "bug",
  ],
  [
    "My computer keeps restarting",
    "Events Power Restart",
    "Was there a stop code or loss of power?",
    "Match kernel power events and bugchecks with the incident. Confirm scheduled maintenance.",
    "Reliability Monitor",
    "power",
  ],
  [
    "Windows Update is failing",
    "Updates Volumes Restart Services",
    "Which update and error code?",
    "Match the latest result by title. Review system space and servicing markers before retry.",
    "Windows Update",
    "refresh-cw",
  ],
  [
    "I cannot access work resources",
    "Identity Device Join Policy VPN Network",
    "Which resource and which work network?",
    "Compare session and process accounts. Check registration separately from join and verify the VPN.",
    "Work Accounts",
    "building-2",
  ],
  [
    "My microphone is not working",
    "Peripherals Devices",
    "Which app and input are selected?",
    "Check the endpoint and microphone permission. Compare Windows input level with the app.",
    "Microphone Privacy",
    "mic",
  ],
  [
    "I cannot hear audio",
    "Peripherals Devices",
    "Headset or speakers?",
    "Check the selected output and per-app volume. Test system sounds first.",
    "Sound Settings",
    "volume-2",
  ],
  [
    "My camera is not working",
    "Peripherals Devices",
    "Does the camera work in another app?",
    "Check the physical shutter, selected camera and privacy policy.",
    "Camera Privacy",
    "camera",
  ],
  [
    "My computer has low disk space",
    "Volumes Disks Reliability",
    "Which volume and how much room is required?",
    "Inspect the folder totals in Storage. Preview cleanup with the employee before removing anything.",
    "Storage Settings",
    "hard-drive",
  ],
  [
    "My battery drains quickly",
    "Battery Capacity Power Processes",
    "How long does it run unplugged?",
    "Compare design and full charge capacity. Review plan and high-use tasks.",
    "Power Options",
    "battery-charging",
  ],
  [
    "My second monitor is missing",
    "Graphics Peripherals Devices",
    "Is a dock or adapter involved?",
    "Check display mode, input and cable. Compare monitor enumeration with and without the dock.",
    "Display Settings",
    "monitor",
  ],
  [
    "My USB device is not recognized",
    "Peripherals Devices Drivers",
    "Does another port work?",
    "Check the device status code, hub power and approved driver. Test a known-good port.",
    "Device Manager",
    "usb",
  ],
  [
    "My VPN is not connecting",
    "VPN Network Proxy Profile",
    "Which VPN client and network?",
    "Verify internet access first. Check profile, routes and client status. Third-party VPNs need client-specific review.",
    "VPN Settings",
    "key-round",
  ],
  [
    "OneDrive is not syncing",
    "Applications Startup Processes Volumes",
    "What does the sync status say?",
    "Check the client, free space and account quota with the user. Retry a known test file.",
    "Startup Settings",
    "cloud",
  ],
];
const linkTool = (name) => btn("tool:" + name, name, "external-link", "border");
function troubleshoot() {
  if (flow === null)
    return (
      head() +
      `<p>Choose the symptom the employee reported. Recent results are reused for two minutes.</p><br><div class="grid">${workflows.map(([t, , , , , i], n) => `<button class="card tile" data-do="flow:${n}"><div class="symbol">${ico(i)}</div><strong class="space">${esc(t)}</strong>${ico("chevron-right", "dim")}</button>`).join("")}</div>`
    );
  const [t, k, q, d, a] = workflows[flow],
    keys = k.split(" "),
    f = findings().filter((x) => keys.includes(x.method));
  return (
    head(btn("back", "All symptoms", "arrow-left", "border")) +
    `<div class="stack"><div class="card pad stack"><h2>${esc(t)}</h2><label>${esc(q)}<input id="symptom" class="space" value="${esc(symptom)}" placeholder="Employee’s observations"></label><div class="row wrap">${keys.map((k) => btn("evidence:" + k, k + " · " + (cache[k]?.state || "Pending"), "", "border")).join("")}</div></div>${panel("Evidence", "list-checks", issues(f))}<div class="card pad stack"><h2>Next steps</h2><p>${esc(d)}</p><div class="row wrap">${linkTool(a)}${go("Repair Center")}${btn("verify", "Repeat checks", "rotate-cw", "border")}</div><label>Reproduce the original symptom<select id="verification">${["Unverified", "Still occurs", "Improved", "Resolved"].map((x) => `<option ${verification === x ? "selected" : ""}>${x}</option>`).join("")}</select></label><div class="row">${btn("copy", "Copy ticket", "copy", "primary")}${go("Reports")}</div></div></div>`
  );
}
function flowCheck(force) {
  if (scan) {
    queued = () => {
      if (flow !== null) flowCheck(force);
    };
    toast("Guided checks queued after this scan.");
    return;
  }
  const tasks = workflows[flow][1]
    .split(" ")
    .filter(
      (k) =>
        k !== "Performance" &&
        (force || !cache[k] || Date.now() - cache[k].at > 120000),
    );
  if (tasks.length) begin(tasks.join(" "), "Guided checks");
}
function stateTag(s) {
  return tag(
    s,
    s === "Collected" ? "ok" : s === "Access Restricted" ? "warn" : "",
  );
}
const fmt = (k, v) =>
  v == null || v === ""
    ? "—"
    : typeof v === "boolean"
      ? yes(v)
      : ["Size", "Free", "RAM", "Capacity"].includes(k) && typeof v === "number"
        ? size(v)
        : String(v);
let lists = {};
function table(k) {
  const c = cache[k],
    running = scan?.plan.includes(k) && !scan.done.includes(k);
  const s = running ? "Refreshing" : c?.state || "Not scanned";
  let data = rows(k).map((r, i) => [r, i]);
  if (k === "Events")
    data = data.filter(([r]) =>
      interval === "custom"
        ? (!from || r.Time.slice(0, 10) >= from) &&
          (!to || r.Time.slice(0, 10) <= to)
        : r.Epoch * 1000 > Date.now() - Number(interval) * 3600000,
    );
  if (filter)
    data = data.filter(([r]) =>
      Object.values(r).join(" ").toLowerCase().includes(filter.toLowerCase()),
    );
  const keys = [...new Set(rows(k).flatMap((r) => Object.keys(r)))].filter(
    (x) => !["Epoch", "Record"].includes(x),
  );
  const sort = sorts[k];
  if (sort)
    data.sort(
      ([a], [b]) =>
        String(a[sort.key] ?? "").localeCompare(
          String(b[sort.key] ?? ""),
          undefined,
          { numeric: true },
        ) * sort.dir,
    );
  lists[k] = { keys, data };
  let content = "";
  if (!data.length)
    content = `<div class="pad dim">${esc(running ? "Reading Windows provider…" : rows(k).length ? "No matching rows" : s === "Access Restricted" ? "Check authorization and enterprise policy." : s === "Not Applicable" ? "This device does not provide this component." : s === "Collected" ? "No matching records returned." : c?.reason || "No records available. Check provider support or retry.")}</div>`;
  else if (
    data.length === 1 &&
    keys.length > 5 &&
    ["Device", "Identity", "Join", "Processor", "Network"].includes(k)
  )
    content = `<dl>${keys.map((x) => label(x, fmt(x, data[0][0][x]))).join("")}</dl>`;
  else
    content = `<div class="tablebox" data-list="${k}"><table><thead><tr>${keys.map((x, i) => `<th tabindex="0" data-do="sort:${k}:${i}">${esc(x)} ${sort?.key === x ? (sort.dir === 1 ? "↑" : "↓") : ""}</th>`).join("")}</tr></thead><tbody></tbody></table></div>`;
  return panel(
    k + "  ·  " + data.length,
    "layers",
    content,
    `<small class="extra">${c ? time(c.at) : ""}</small>${stateTag(s)}${c ? ib("copyrows:" + k, "copy", "Copy these results") : ""}${ib("run:" + k, "refresh-cw", "Refresh " + k)}`,
  );
}
function virtual(el) {
  const k = el.dataset.list,
    { keys, data } = lists[k],
    height = parseInt(
      getComputedStyle(document.body).getPropertyValue("--row"),
    ),
    start = Math.max(0, Math.floor(el.scrollTop / height) - 7),
    end = Math.min(data.length, start + 48);
  if (el.dataset.first === String(start)) return;
  el.dataset.first = start;
  const gap = (n) =>
    n > 0
      ? `<tr aria-hidden="true"><td colspan="${keys.length}" style="height:${n * height}px;padding:0;border:0"></td></tr>`
      : "";
  el.querySelector("tbody").innerHTML =
    gap(start) +
    data
      .slice(start, end)
      .map(
        ([r, i]) =>
          `<tr tabindex="0" data-do="row:${k}:${i}">${keys.map((x) => `<td title="${esc(fmt(x, r[x]))}">${esc(fmt(x, r[x]))}</td>`).join("")}</tr>`,
      )
      .join("") +
    gap(data.length - end);
}
function moduleView() {
  const keys = modules[page],
    tool = toolsByPage[page];
  let extra = "";
  if (page === "Performance")
    extra = `<div id="charts" class="grid">${charts()}</div>`;
  if (page === "Storage") {
    extra =
      rows("Volumes")
        .map((v) =>
          panel(
            v.Drive + "  ·  " + size(v.Free) + " free of " + size(v.Size),
            "hard-drive",
            `<div class="pad">${track(v.Size && v.Free != null ? 100 - (100 * v.Free) / v.Size : 0)}<p>${esc(v.Format || "Unknown")} · ${size(v.Size && v.Free != null ? v.Size - v.Free : null)} used</p></div>`,
          ),
        )
        .join("") +
      `<div class="row wrap">${btn("run:Space", "Analyze Temp, Downloads and Packages", "folder-search", "border")}${linkTool("Disk Cleanup")}</div>`;
    if (cache.Space) extra += table("Space");
  }
  if (page === "Network")
    extra =
      `<div class="card pad"><h3>Active path test</h3><p>Send one echo to the first configured IPv4 gateway, resolve www.microsoft.com and send an HTTPS HEAD request to that host. No application data is included. The destination will see your public IP.</p>${btn("run:Gateway DNS HTTPS", "Run external tests", "globe", "border")}</div>` +
      ["Gateway", "DNS", "HTTPS"]
        .filter((k) => cache[k])
        .map(table)
        .join("");
  if (page === "Event Logs")
    extra = `<div class="row wrap">${[
      ["1", "1 hour"],
      ["24", "24 hours"],
      ["168", "7 days"],
      ["720", "30 days"],
      ["custom", "Custom"],
    ]
      .map(([v, t]) =>
        btn("range:" + v, t, "", interval === v ? "border blue" : ""),
      )
      .join(
        "",
      )}${interval === "custom" ? `<input type="date" id="from" aria-label="From" value="${from}"> to <input type="date" id="to" aria-label="To" value="${to}">` : ""}</div>`;
  if (page === "User and Domain")
    extra = `<div class="row wrap">${tag(membership, "blue")}${tag(one("Identity").Account || "Unknown")}${tag(yes(one("Identity").Administrator, "Local administrator", "Standard user"))}${tag(yes(info.elevated, "Elevated", "Not elevated"))}</div>`;
  return (
    head(
      search() + linkTool(tool) + ib("refresh", "refresh-cw", "Refresh module"),
    ) +
    `<div class="stack">${hints[page] ? `<p>${esc(hints[page])}</p>` : ""}${extra}${keys.map(table).join("")}</div>`
  );
}
function allIssues() {
  const items = findings().filter(
    (f) =>
      (!issueFilter || issueFilter === f.severity) &&
      JSON.stringify(f).toLowerCase().includes(filter.toLowerCase()),
  );
  const correlation =
    items.some((f) => f.method === "Volumes") &&
    items.some((f) => ["Updates", "Events"].includes(f.method));
  return (
    head(search()) +
    `<div class="stack"><div class="row wrap">${["", ...rank].map((x) => btn("severity:" + x, x || "All", "", x === issueFilter ? "blue border" : "")).join("")}</div>${correlation ? "<p>Possible common cause · Low space may affect updates and application writes. Compare timestamps before attributing failures.</p>" : ""}${panel(items.length + " findings", "triangle-alert", issues(items, items.length))}</div>`
  );
}
function toolbox() {
  const tools = info.tools.filter(([g, t]) =>
    (g + t).toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    head(search("Find Windows tools")) +
    `<div class="stack">${
      ["Favorites", ...new Set(tools.map((t) => t[0]))]
        .map((g) => {
          const list = tools.filter(([a, t]) =>
            g === "Favorites" ? prefs.favorites.includes(t) : a === g,
          );
          return list.length
            ? `<h2>${g}</h2><div class="grid">${list.map(([, t, on]) => `<div class="card row" style="padding:5px">${ib("favorite:" + t, "star", prefs.favorites.includes(t) ? "Remove favorite" : "Add favorite").replace('class="ico"', 'class="ico ' + (prefs.favorites.includes(t) ? "orange" : "dim") + '"')}<button class="space" style="justify-content:start" data-do="tool:${t}" ${on ? "" : 'disabled title="Missing from System32 or unsupported edition"'}><span class="ell">${t}</span><span class="space"></span>${on ? ico("external-link", "dim") : tag("Unavailable")}</button></div>`).join("")}</div>`
            : "";
        })
        .join("") || empty("No matching tools")
    }</div>`
  );
}
function historyView() {
  let list = prefs.history ? archive : session;
  if (scan) list = [scan, ...list];
  return (
    head(btn("clear", "Clear history", "trash-2", "border")) +
    `<div class="stack">${
      list
        .map((s) =>
          panel(
            s.label + " · " + stamp(s.start),
            "history",
            `<div class="pad stack small">${track((s.done.length * 100) / (s.plan.length || 1))}<p>${s.done.length}/${s.plan.length} checks · ${(((s.end || Date.now()) - s.start) / 1000).toFixed(2)} s</p>${[
              [
                "Collected",
                s.done.filter(
                  (k) => ![...s.failed, ...s.restricted, ...s.na].includes(k),
                ),
              ],
              ["Unavailable or truncated", s.failed],
              ["Access restricted", s.restricted],
              ["Not applicable", s.na],
              [
                "Pending or cancelled",
                s.plan.filter((k) => !s.done.includes(k)),
              ],
            ]
              .map(([t, v]) =>
                v.length ? `<div><b>${t}</b> · ${esc(v.join(", "))}</div>` : "",
              )
              .join("")}</div>`,
            tag(s.state || "Running"),
          ),
        )
        .join("") || empty("No history")
    }</div>`
  );
}
function repairs() {
  return (
    head() +
    `<div class="stack"><p>Review impact and verify your authorization. Each operation requires confirmation. Windows may request elevation.</p>${info.repairs.map(([n, d, k]) => panel(n, "wrench", `<div class="pad"><p>${esc(d)}</p><small>Verification · ${esc(k)} · ${n === "Battery report" ? "Current user" : "Administrator"}</small></div>`, btn("repair:" + n, "Review", "chevron-right", "border"))).join("")}<div class="row wrap">${["Windows Update", "Storage Settings", "Network Settings", "Device Manager", "Windows Troubleshooting"].map(linkTool).join("")}</div><h2>Activity</h2>${actions.map((a) => panel(a.action + " · " + stamp(a.at), "history", `<div class="pad"><p>${esc(a.outcome)}</p><pre>Before\n${esc(a.before)}\nAfter\n${esc(a.after)}</pre></div>`)).join("") || empty("No actions recorded")}</div>`
  );
}
function settings() {
  return (
    head() +
    `<div class="stack">${panel("Appearance", "sun", `<div class="pad stack"><div class="row wrap">${btn("theme", "Switch to " + (prefs.theme === "light" ? "dark" : "light"), "sun", "border")}${["compact", "normal", "roomy"].map((k) => btn("density:" + k, k, "", prefs.density === k ? "border blue" : "")).join("")}</div>${check("solid", "Opaque panels") + check("still", "Reduce motion")}</div>`)}
 ${panel("Diagnostics and privacy", "shield", `<div class="pad stack">${check("history", "Save scan coverage and action summaries on this device")}<p>Device inventory and technician notes stay in memory. Clearing history removes scan and repair records. Exported files remain.</p><div class="row">${btn("clear", "Clear history", "trash-2", "border")}</div><label>Free space alert below (%) <input type="number" data-pref="space" min="1" max="50" value="${prefs.space}"></label><label>CPU pressure threshold (%) <input type="number" data-pref="cpu" min="50" max="100" value="${prefs.cpu}"></label><small>Disk settings apply at the next scan. CPU requires ten consecutive readings.</small></div>`)}
 ${panel("Session measurements", "activity", `<dl>${label("Host to UI ready", info.shell + " ms")}${label("First device response", info.deviceMs ? info.deviceMs + " ms" : "Pending")}${label("Longest UI task", Math.round(stall) + " ms")}</dl>`)}</div>`
  );
}
const check = (key, t) =>
  `<label><input type="checkbox" data-pref="${key}" ${prefs[key] ? "checked" : ""}>${t}</label>`;
function render() {
  lists = {};
  main.innerHTML = (
    {
      Dashboard: dashboard,
      "All Findings": allIssues,
      Troubleshoot: troubleshoot,
      "Scan History": historyView,
      "IT Toolbox": toolbox,
      "Repair Center": repairs,
      Settings: settings,
      Reports: reports,
    }[page] || moduleView
  )();
  $$(".tablebox").forEach((el) => {
    virtual(el);
    el.onscroll = () => virtual(el);
  });
}

const sessionStart = Date.now();
function reports() {
  const m = reportModel(reportMode, redact);
  return (
    head(btn("copy", "Copy ticket", "copy", "border")) +
    `<div class="stack"><div class="card pad stack"><div class="row wrap">${["Executive", "Technician", "Support ticket"].map((t) => btn("mode:" + t, t, "", t === reportMode ? "blue border" : "")).join("")}</div><label><input id="redact" type="checkbox" ${redact ? "checked" : ""}>Redact identifiers, free text and raw evidence</label><textarea id="notes" rows="3" aria-label="Technician notes" placeholder="Add technician notes for an internal report…" maxlength="5000">${esc(notes)}</textarea><div class="row wrap">${["PDF", "HTML", "JSON", ...(reportMode === "Technician" ? ["CSV"] : [])].map((t) => btn("export:" + t.toLowerCase(), t, "file-down", t === "PDF" ? "primary" : "border")).join("")}</div><small>CSV contains inventory only. PDF uses Latin characters. Use HTML for other scripts. Review sensitive details before sharing.</small></div>${panel("Export preview", "eye", `<pre class="pad" id="preview">${esc(reportText(m))}</pre>`, tag(redact ? "Redacted" : "Contains local data", redact ? "ok" : "warn"))}</div>`
  );
}
async function exportReport(ext) {
  try {
    const m = reportModel(reportMode, redact);
    const data =
      ext === "pdf"
        ? await asPDF(m)
        : ext === "html"
          ? asHTML(m)
          : ext === "csv"
            ? asCSV(m)
            : JSON.stringify(m, null, 2);
    if (data.length > 24000000) throw Error("Size limit");
    send("save", ext, data);
  } catch {
    toast("Export failed. Try HTML or a shorter report.");
  }
}
function inspect(title, body, copy) {
  side.hidden = false;
  inspectText = copy;
  side.innerHTML = `<div class="handle"></div><div class="row"><span class="eyebrow">Inspection</span><div class="space"></div>${ib("copydetail", "copy", "Copy details")}${ib("hide", "x", "Close details")}</div><br><h2>${esc(title)}</h2><br>${body}`;
  side.scrollTop = 0;
  $(".handle").onpointerdown = (e) => {
    e.target.setPointerCapture(e.pointerId);
    e.target.onpointermove = (x) => {
      if (x.buttons)
        document.body.style.setProperty(
          "--side",
          Math.min(650, Math.max(270, innerWidth - x.clientX)) + "px",
        );
    };
  };
}
function inspectFinding(id) {
  const f = findings().find((x) => x.id === id);
  if (!f) return;
  selected = id;
  const action = info.repairs.find((a) => a[0] === f.action);
  const body = [
    ["Observed", f.observed],
    ["Expected", f.expected],
    ["Possible causes", f.cause],
    ["Impact", f.impact],
    ["Investigate", f.step],
    [
      "Permissions and impact",
      action
        ? action[1] +
          " · " +
          (action[0] === "Battery report" ? "Current user" : "Administrator")
        : f.severity === "Access Restricted"
          ? "Additional access required. No changes made."
          : "Read-only recheck. Windows tools may require administrator approval.",
    ],
    [
      "Verify",
      "Repeat " +
        f.method +
        " and reproduce the original symptom. Compare with the observation above.",
    ],
  ];
  inspect(
    f.title,
    `<div class="row wrap">${sev(f)}${tag(f.confidence + " confidence")}</div><p class="mono">${esc(f.id)} · ${stamp(f.at)}</p>${body.map(([t, d]) => `<div class="eyebrow">${t}</div><p>${esc(d)}</p>`).join("")}<br><div class="row wrap">${btn(f.method === "Performance" ? "page:Performance" : ["Gateway", "DNS", "HTTPS"].includes(f.method) ? "page:Network" : "run:" + f.method, "Recheck " + f.method, "refresh-cw", "border")}${action ? btn("repair:" + f.action, f.action, "wrench", "primary") : f.action ? linkTool(f.action) : ""}</div>`,
    f.title + "\n" + body.map((r) => r.join(" · ")).join("\n"),
  );
  refreshView();
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement("textarea");
    document.body.append(el);
    el.value = text;
    el.select();
    let ok = document.execCommand("copy");
    el.remove();
    if (!ok) {
      toast("Clipboard access denied");
      return;
    }
  }
  toast("Copied to clipboard");
}
function palette() {
  dialog.innerHTML =
    '<input aria-label="Search" placeholder="Search pages, commands and Windows tools"><div class="scroll"></div>';
  const input = dialog.querySelector("input"),
    list = dialog.querySelector(".scroll");
  const commands = [
    ["quick", "Quick Scan"],
    ["full", "Full Scan"],
    ["copy", "Copy ticket"],
    ...pages.map((p) => ["page:" + p, p]),
    ...info.tools.map(([, t]) => ["tool:" + t, "Open " + t]),
  ];
  input.oninput = () => {
    list.innerHTML =
      commands
        .filter(([, t]) => t.toLowerCase().includes(input.value.toLowerCase()))
        .map(([op, t], i) => btn(op, t, "arrow-up-right", i ? "" : "selected"))
        .join("") || empty("No matching commands");
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") list.querySelector("button")?.click();
    if (e.key === "ArrowDown") list.querySelector("button")?.focus();
  };
  input.oninput();
  dialog.showModal();
  input.focus();
}
function clearHistory() {
  if (!confirm("Remove saved scan and action history from this device?"))
    return;
  archive = [];
  session = [];
  actions = [];
  localStorage.removeItem("archive");
  localStorage.removeItem("actions");
  render();
}
function dispatch(cmd) {
  const [op, a, b] = cmd.split(":");
  switch (op) {
    case "min":
    case "max":
    case "close":
      send(op);
      break;
    case "page":
      navigate(a);
      break;
    case "drop":
      tabs = tabs.filter((x) => x !== a);
      if (page === a) navigate(tabs.at(-1), false);
      else renderChrome();
      break;
    case "theme":
      prefs.theme = prefs.theme === "dark" ? "light" : "dark";
      savePrefs();
      renderChrome();
      refreshView();
      break;
    case "rail":
      prefs.rail = !prefs.rail;
      savePrefs();
      renderChrome();
      break;
    case "fold":
    case "favorite": {
      const key = op === "fold" ? "folded" : "favorites";
      prefs[key] = prefs[key].includes(a)
        ? prefs[key].filter((x) => x !== a)
        : [...prefs[key], a];
      savePrefs();
      nav();
      render();
      break;
    }
    case "quick":
    case "full":
      begin(op === "quick" ? "Quick" : "Full");
      break;
    case "cancel":
      if (scan) {
        send("cancel");
        finish(true);
      }
      break;
    case "refresh":
      begin(
        modules[page]?.join(" ") ||
          [
            ...new Set([
              "Device",
              "Identity",
              "Join",
              "Processor",
              "Volumes",
              "Network",
              "Profile",
              "Restart",
              ...Object.keys(cache).filter(
                (k) =>
                  !["Performance", "Gateway", "DNS", "HTTPS", "Space"].includes(
                    k,
                  ),
              ),
            ]),
          ].join(" "),
        "Refresh",
      );
      break;
    case "run":
      begin(a, a.split(" ").length > 3 ? "Targeted scan" : a);
      break;
    case "tool":
      send("tool", a);
      break;
    case "repair": {
      if (repair || scan) {
        toast("Wait for current operations to finish first.");
        break;
      }
      const keys = info.repairs.find((r) => r[0] === a)?.[2];
      if (!keys) break;
      if (
        keys
          .split(" ")
          .some((k) => !cache[k] || Date.now() - cache[k].at > 120000)
      ) {
        begin(keys, "Baseline for " + a);
        toast(
          "Collecting a current baseline. Select the action again when complete.",
        );
        break;
      }
      repair = { keys, name: a, before: snapshot(keys) };
      send("repair", a);
      renderStatus();
      break;
    }
    case "issue":
      inspectFinding(a);
      break;
    case "row": {
      const r = rows(a)[+b];
      if (r)
        inspect(
          a,
          `<dl>${Object.entries(r)
            .map(([k, v]) => label(k, fmt(k, v)))
            .join("")}</dl>` +
            (a === "Events"
              ? "<p>Compare the provider and timestamp with the incident. Review the full event locally to distinguish application, service and hardware causes.</p>" +
                linkTool("Event Viewer")
              : ""),
          JSON.stringify(r, null, 2),
        );
      break;
    }
    case "sort": {
      const key = lists[a].keys[+b];
      sorts[a] = { key, dir: sorts[a]?.key === key ? -sorts[a].dir : 1 };
      render();
      break;
    }
    case "hide":
      side.hidden = true;
      selected = null;
      refreshView();
      break;
    case "copydetail":
      copyText(inspectText);
      break;
    case "copyrows":
      copyText(
        JSON.stringify(
          lists[a].data.map((r) => r[0]),
          null,
          2,
        ),
      );
      break;
    case "copy":
      copyText(
        reportText(
          reportModel("Support ticket", page === "Reports" ? redact : true),
        ),
      );
      break;
    case "flow":
      flow = +a;
      symptom = "";
      verification = "";
      flowCheck(false);
      render();
      break;
    case "verify":
      flowCheck(true);
      break;
    case "back":
      flow = null;
      symptom = "";
      verification = "";
      render();
      break;
    case "evidence":
      navigate(
        Object.keys(modules).find((p) => modules[p].includes(a)) ||
          "Performance",
        false,
      );
      break;
    case "mode":
      reportMode = a;
      render();
      break;
    case "export":
      exportReport(a);
      break;
    case "range":
      interval = a;
      render();
      break;
    case "severity":
      issueFilter = a;
      render();
      break;
    case "density":
      prefs.density = a;
      savePrefs();
      theme();
      render();
      break;
    case "clear":
      clearHistory();
      break;
    case "search":
      palette();
      break;
  }
}
document.onclick = (e) => {
  const action = e.target.closest("[data-do]")?.dataset.do;
  $(".menu")?.remove();
  if (dialog.open && (action || e.target === dialog)) dialog.close();
  if (action) dispatch(action);
};
document.oncontextmenu = (e) => {
  if (e.target.closest("input,textarea") || window.getSelection()?.toString())
    return;
  e.preventDefault();
  $(".menu")?.remove();
  const row = e.target.closest("tr[data-do]"),
    p = e.target.closest("nav button")?.dataset.do;
  const el = document.createElement("div");
  el.className = "menu";
  el.style.cssText = `left:${Math.min(e.clientX, innerWidth - 205)}px;top:${Math.min(e.clientY, innerHeight - 125)}px`;
  el.innerHTML =
    (row
      ? btn(row.dataset.do, "Inspect record", "eye")
      : p
        ? btn(p, "Open workspace", "arrow-up-right")
        : "") +
    btn("refresh", "Refresh", "refresh-cw") +
    btn("copy", "Copy ticket", "copy");
  document.body.append(el);
};
document.oninput = (e) => {
  const el = e.target;
  if (el.id === "filter") {
    filter = el.value;
    const pos = el.selectionStart;
    render();
    $("#filter").focus();
    $("#filter").setSelectionRange(pos, pos);
  }
  if (el.id === "notes") {
    notes = el.value;
    $("#preview").textContent = reportText(reportModel(reportMode, redact));
  }
  if (el.id === "symptom") symptom = el.value;
};
document.onchange = (e) => {
  const el = e.target,
    k = el.dataset.pref;
  if (k) {
    prefs[k] =
      el.type === "checkbox"
        ? el.checked
        : Math.max(+el.min, Math.min(+el.max, +el.value));
    savePrefs();
    theme();
    render();
  }
  if (el.id === "redact") {
    redact = el.checked;
    render();
  }
  if (el.id === "verification") verification = el.value;
  if (el.id === "from") {
    from = el.value;
    render();
  }
  if (el.id === "to") {
    to = el.value;
    render();
  }
};
document.onkeydown = (e) => {
  if (e.key === "Escape") {
    if (dialog.open) return;
    $(".menu")?.remove();
    dispatch("hide");
  }
  if (e.key === "Enter" && e.target.matches("th,tr")) e.target.click();
  const action = e.ctrlKey
    ? {
        k: "search",
        b: "rail",
        e: "page:Reports",
        f: $("#filter") ? "filter" : "search",
      }[e.key.toLowerCase()]
    : e.key === "F5"
      ? "refresh"
      : null;
  if (action) {
    e.preventDefault();
    if (dialog.open) dialog.close();
    if (action === "filter") $("#filter").focus();
    else dispatch(action);
  }
};
$("header").onmousedown = (e) => {
  if (!e.target.closest("button") && e.button === 0)
    send(e.detail === 2 ? "max" : "drag");
};
for (const d of ["n", "e", "w", "s", "ne", "nw", "sw", "se"]) {
  const el = document.createElement("div");
  el.className = "resize";
  const names = { n: "top", s: "bottom", e: "right", w: "left" };
  el.style.cssText =
    `cursor:${d}-resize;width:${/[we]/.test(d) ? "5px" : "100%"};height:${/[ns]/.test(d) ? "5px" : "100%"};` +
    [...d].map((k) => names[k] + ":0").join(";");
  el.onmousedown = () => send("resize", d);
  document.body.append(el);
}
if (window.PerformanceObserver)
  try {
    new PerformanceObserver((l) =>
      l.getEntries().forEach((x) => (stall = Math.max(stall, x.duration))),
    ).observe({ type: "longtask" });
  } catch {}
send("ready");
