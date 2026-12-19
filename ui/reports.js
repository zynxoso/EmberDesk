if (typeof window !== "undefined")
  window.addEventListener("error", (e) => {
    document.querySelector("#toast").textContent =
      "Interface error at line " + e.lineno + " · " + e.message;
  });
("use strict");
const safeFields = new Set([
  "Build",
  "Windows",
  "Size",
  "Free",
  "Capacity",
  "RAM",
  "Status",
  "State",
  "Health",
  "Code",
  "Result",
  "Count",
  "ID",
  "Level",
  "CPU %",
  "Private MiB",
  "Responding",
  "StartMode",
  "ConfigManagerErrorCode",
  "Enabled",
  "Protection",
  "SourceSafe",
  "Domain",
  "AzureAdJoined",
  "Administrator",
  "Account",
  "Update",
  "Servicing",
  "Power",
  "cpu",
  "memory",
  "uptime",
  "available",
  "total",
  "DHCP",
  "Mbps",
  "Echo",
  "HTTP",
  "Addresses",
]);
function sanitized(k, v) {
  if (!safeFields.has(k)) return "[redacted]";
  if (typeof v !== "string") return v;
  if (k === "Windows") return v.match(/Windows (10|11)/)?.[0] || "Windows";
  if (k === "Build") return /^\d+$/.test(v) ? v : "[redacted]";
  return /^(Local account|Domain account|Microsoft account|Entra account|Unknown|Running|Stopped|Up|Down|OK|Healthy|Warning|Unhealthy|On|Off|True|False|Succeeded|Failed|Success|TimedOut|Auto|Manual|Disabled)$/i.test(
    v,
  )
    ? v
    : "[redacted]";
}
function reportModel(mode, privateMode) {
  const d = one("Device"),
    f = findings(),
    tech = mode === "Technician",
    short = mode === "Support ticket";
  const model = {
    mode,
    generated: new Date().toISOString(),
    redacted: privateMode,
    device: privateMode ? "[redacted]" : info.computer,
    windows: privateMode ? sanitized("Windows", d.Windows || "") : d.Windows,
    build: privateMode ? sanitized("Build", d.Build) : d.Build,
    join: membership,
    symptom: flow === null ? "No guided symptom selected" : workflows[flow][0],
    context: privateMode ? "[withheld]" : symptom,
    verification: verification || "Unverified",
    scans: session
      .slice(0, short ? 3 : 20)
      .map((s) => ({
        scan: s.label,
        at: stamp(s.start),
        state: s.state,
        completed: s.done.length,
        planned: s.plan.length,
        restricted: s.restricted,
        unavailable: s.failed,
      })),
    actions: actions.filter((x) => x.at >= sessionStart),
    notes: privateMode ? "[withheld]" : notes,
    findingCount: f.length,
    findings: f
      .slice(0, tech ? f.length : short ? 5 : 8)
      .map((x) => ({
        ...x,
        observed: privateMode ? "[withheld]" : x.observed,
        at: stamp(x.at),
      })),
    next:
      flow === null
        ? f[0]?.step ||
          "Review coverage and reproduce the issue with the employee."
        : workflows[flow][3],
  };
  if (tech)
    model.inventory = Object.entries(cache).map(([key, c]) => ({
      key,
      state: c.state,
      at: stamp(c.at),
      rows: c.rows.map((r) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [
            k,
            privateMode ? sanitized(k, v) : v,
          ]),
        ),
      ),
    }));
  return model;
}
function reportText(m) {
  const lines = [
    "EmberDesk  /  " + m.mode,
    m.generated + "  ·  " + (m.redacted ? "Redacted" : "Internal use"),
    "",
    m.device +
      "  ·  " +
      (m.windows || "Windows") +
      " " +
      (m.build || "") +
      "  ·  " +
      m.join,
    "Symptom  " + m.symptom,
    "Context  " + m.context,
    "Verification  " + m.verification,
    "",
    "FINDINGS  /  " + m.findingCount,
  ];
  for (const f of m.findings) {
    lines.push(f.severity + "  ·  " + f.title + "  /  " + f.method, f.step);
    if (m.mode === "Technician")
      lines.push(
        f.id + "  ·  " + f.at + "  ·  " + f.confidence + " confidence",
        "Observed  " + f.observed,
        "Expected  " + f.expected,
        "Possible cause  " + f.cause,
        "Impact  " + f.impact,
        "Action  " + (f.action || "Investigate manually"),
        "",
      );
  }
  if (m.findings.length < m.findingCount)
    lines.push("Showing highest priority items only.");
  lines.push("", "CHECKS");
  for (const s of m.scans)
    lines.push(
      s.scan +
        " · " +
        s.at +
        " · " +
        s.state +
        " · " +
        s.completed +
        "/" +
        s.planned +
        (s.restricted.length
          ? " · Restricted " + s.restricted.join(", ")
          : "") +
        (s.unavailable.length
          ? " · Unavailable " + s.unavailable.join(", ")
          : ""),
    );
  lines.push("", "ACTIONS");
  for (const a of m.actions)
    lines.push(
      stamp(a.at) + "  " + a.action + " · " + a.outcome,
      "Before  " + a.before,
      "After  " + a.after,
    );
  if (!m.actions.length) lines.push("None recorded in this session.");
  lines.push(
    "",
    "NEXT STEPS",
    m.next,
    "",
    "TECHNICIAN NOTES",
    m.notes || "None",
  );
  for (const inv of m.inventory || []) {
    lines.push(
      "",
      inv.key.toUpperCase() + "  /  " + inv.state + " · " + inv.at,
    );
    for (const row of inv.rows)
      lines.push(
        Object.entries(row)
          .map(([k, v]) => k + " " + (v ?? "—"))
          .join("   |   "),
      );
  }
  return lines.join("\n");
}
function asCSV(m) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const body = [["Check", "State", "Time", "Record", "Property", "Value"]];
  for (const c of m.inventory || [])
    c.rows.forEach((r, i) =>
      Object.entries(r).forEach(([k, v]) =>
        body.push([c.key, c.state, c.at, i + 1, k, v]),
      ),
    );
  return "\ufeff" + body.map((r) => r.map(cell).join(",")).join("\r\n");
}
function asHTML(m) {
  return (
    '<!doctype html><meta charset="utf-8"><title>EmberDesk report</title><style>body{font:15px Segoe UI,sans-serif;max-width:960px;margin:40px auto;border-top:5px solid #ff6a1a;padding:15px;color:#222}pre{font:13px/1.65 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>EmberDesk</h1><pre>' +
    esc(reportText(m)) +
    "</pre>"
  );
}
async function asPDF(m) {
  if (!window.jspdf)
    await new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "/pdf.js";
      s.onload = ok;
      s.onerror = fail;
      document.head.append(s);
    });
  const pdf = new window.jspdf.jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
  });
  let y = 0,
    pageNum = 0;
  function next() {
    if (pageNum) pdf.addPage();
    pdf.setFillColor(255, 106, 26).rect(35, 30, 7, 19, "F");
    pdf.setFont("helvetica", "bold").setFontSize(16).text("EmberDesk", 51, 45);
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(9)
      .text("Diagnostics    /    " + ++pageNum, 480, 45);
    y = 74;
  }
  next();
  for (const line of reportText(m).split("\n")) {
    const section = /^[A-Z ]+($|  \/)/.test(line);
    pdf
      .setFont("helvetica", section ? "bold" : "normal")
      .setFontSize(section ? 11 : 9);
    for (const part of pdf.splitTextToSize(
      line.replace(/[^\x20-\xff]/g, "?"),
      520,
    )) {
      if (y > 795) next();
      pdf.text(part, 35, y);
      y += 13;
    }
  }
  return pdf.output("datauristring").split(",")[1];
}
if (typeof module !== "undefined")
  module.exports = { sanitized, asCSV, reportText, asHTML };
