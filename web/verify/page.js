"use strict";
// Signal verification: the page. The logic is in verify/core.js. No file leaves the computer.
(() => {
  const V = Verify, el = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const STEPS = ["Load the two files", "Report"];
  const T = { mode: "plan", step: 0, record: null, recordName: "", table: null, tableName: "", result: null, roles: null, order: null, pairs: {}, open: false, stored: false, toggled: new Map(), filter: "all", query: "", printing: false, info: { station: "", tester: "", note: "" }, bytes: null, forced: {} };
  const source = (side) => V.SOURCES[side][el(side === "testset" ? "vTsSel" : "vHmiSel").selectedIndex] || V.SOURCES[side][0];

  // ---------------------------------------------------------------- frame
  function setMode(mode) {
    T.mode = mode;
    el("pmain").hidden = el("nav").hidden = mode !== "plan";
    el("vmain").hidden = el("vnav").hidden = mode !== "verify";
    document.body.classList.toggle("verify", mode === "verify");
    el("demo").dataset.video = (mode === "verify" ? "signal" : "logic") + "|playlist"; Videos.apply();        // the demo button opens the video of the open tab
    document.querySelectorAll("#modes button").forEach((b) => b.classList.toggle("a", b.dataset.m === mode));
    try { history.replaceState(null, "", mode === "verify" ? "#verify" : location.pathname + location.search); } catch (e) { /* the address stays as it is */ }
    if (mode === "verify") show(T.step); else if (typeof draw === "function") draw();
  }
  function show(i) {
    if (i === 1 && !(T.result && !T.result.problem)) i = 0;
    T.step = i;
    el("v0").hidden = i !== 0; el("v1").hidden = i !== 1;
    el("vnav").innerHTML = STEPS.map((name, k) => `<div class="step ${k === i ? "on" : k < i ? "done" : ""}" data-k="${k}"><span class="n">${k < i ? "✓" : k + 1}</span>${name}</div>`).join("");
    if (i === 1) report();
    window.scrollTo(0, 0);
  }
  function say(text, kind) { const m = el("vm0"); m.textContent = text || m.dataset.hint; m.className = "msg" + (text ? " " + (kind || "bad") : ""); }
  function status(id, text, bad) { el(id).textContent = text; el(id).className = "fst" + (bad ? " bad" : ""); el(id).closest(".card").classList.toggle("done", !bad && !!text); }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

  // ---------------------------------------------------------------- the two files
  function setRecord(record, name) {
    T.record = record; T.recordName = name; T.pairs = {}; T.toggled = new Map(); T.filter = "all"; T.query = ""; el("vTsName").textContent = name;
    const signals = new Set(record.steps.map((s) => s.key)), ieds = new Set(record.steps.map((s) => s.ied).filter(Boolean));
    if (!record.steps.length) { T.record = null; status("vTsSt", "No test steps were found. Is this the test report?", true); }
    else status("vTsSt", `Read: ${ieds.size ? plural(ieds.size, "IED") + ", " : ""}${plural(signals.size, "signal")}, ${plural(record.steps.length, "test step")}`);
    run();
  }
  async function loadRecord(file) {
    try { setRecord(await source("testset").readFile(new Uint8Array(await file.arrayBuffer())), file.name); }
    catch (e) { T.record = null; el("vTsName").textContent = file.name; status("vTsSt", "This file could not be read. Save the sheet as an Excel workbook (.xlsx) and try again.", true); run(); }
  }
  async function loadTable(file) {
    try {
      T.bytes = new Uint8Array(await file.arrayBuffer()); T.forced = {};
      T.table = source("hmi").readFile(T.bytes); T.tableName = file.name; T.roles = null; T.order = null; T.pairs = {}; T.stored = false;
      el("vHmiName").textContent = file.name;
      status("vHmiSt", `Read: ${plural(T.table.rows.length, "line")}`);
    } catch (e) { T.table = null; el("vHmiName").textContent = file.name; status("vHmiSt", "This file could not be read.", true); }
    run();
  }
  const mapKey = () => "itg-verify-map-" + source("hmi").id;
  function storedMap() { try { const m = JSON.parse(localStorage.getItem(mapKey())); return m && Array.isArray(m.roles) && m.roles.every((x) => V.ROLES.some((y) => y[0] === x)) ? m : null; } catch (e) { return null; } }
  function keepMap() { try { localStorage.setItem(mapKey(), JSON.stringify({ width: T.table.width, roles: T.result.roles, order: T.result.order })); } catch (e) { /* not stored */ } }
  const opts = () => ({ tol: +el("vTol").value, rel: +el("vRel").value, roles: T.roles, order: T.order, pairs: T.pairs });
  function run() {
    T.result = null;
    if (!T.record || !T.table) { el("vReadCard").hidden = true; say(); el("vGo").disabled = true; return; }
    let r = V.compare(T.record, T.table, opts());
    // A column choice the user confirmed for an earlier file is used again only when this file is unclear and the choice still fits it.
    if (!T.roles && (r.problem || !r.sure)) {
      const m = storedMap(), time = m ? m.roles.indexOf("time") : -1;
      if (m && m.width === T.table.width && time >= 0 && r.facts && r.facts[time].isTime) {
        const again = V.compare(T.record, T.table, { ...opts(), roles: m.roles, order: r.facts[time].orders.includes(m.order) ? m.order : null });
        if (!again.problem && again.count.found >= (r.problem ? 1 : r.count.found)) { r = again; T.roles = m.roles.slice(); T.order = again.order; T.stored = true; }
      }
    }
    T.result = r; el("vGo").disabled = !!r.problem;
    if (r.problem) { say(r.problem); status("vHmiSt", `Read: ${plural(T.table.rows.length, "line")}`); }
    else {
      status("vHmiSt", `Read: ${plural(r.events.total, "event")}, ${r.events.inWindow} of them inside the test window`);
      say(r.sure || T.roles ? "Both files are read. Choose \"Show the report\"." : "Check how the HMI file was read, then choose \"Show the report\".", r.sure || T.roles ? "ok" : "bad");
    }
    reading();
  }
  const ORDERS = { ymd: "year, month, day", mdy: "month first", dmy: "day first" };
  // The card that shows how the HMI file was read. Folded when the tool is sure.
  function reading() {
    const r = T.result, t = T.table; el("vReadCard").hidden = false;
    const roleName = (role) => V.ROLES.find((x) => x[0] === role)[1];
    const used = r.roles ? r.roles.map((role, c) => (role ? `column ${c + 1} is ${roleName(role)}` : "")).filter(Boolean).join(", ") : "";
    el("vReadSum").innerHTML = (r.problem ? `<b class="warnt">${esc(r.problem)}</b>` : `<b>${r.sure || T.roles ? "The tool read the file like this:" : "Please check this reading:"}</b> ${esc(used)}.`) +
      `<br>${t.excel ? "Read as an Excel file" : `Encoding ${esc(t.encoding)}, separator ${esc(t.separator)}`}${r.order ? ", dates " + ORDERS[r.order] : ""}.` +
      (T.stored ? "<br>The column choice you confirmed for an earlier file is used." : T.roles ? "<br>You set the columns by hand." : "") +
      ((r.notes || []).length ? `<ul class="ev">${r.notes.map((n) => `<li class="warnt">${esc(n)}</li>`).join("")}</ul>` : "");
    const open = T.open || !!r.problem || !(r.sure || T.roles);
    if (open && r.evidence) el("vReadSum").innerHTML += `<ul class="ev">${r.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`;
    el("vRead").hidden = !open; el("vReadToggle").textContent = open ? "Hide the columns" : "Show how the file was read";
    if (!open) return;
    const linked = new Set(r.signals ? r.signals.flatMap((s) => s.rows.filter((x) => x.ev).map((x) => x.ev.row)) : []);
    const pick = [...linked].sort((a, b) => a - b).slice(0, 4); for (let i = 0; i < t.rows.length && pick.length < 6; i++) if (!pick.includes(i)) pick.push(i);
    pick.sort((a, b) => a - b);
    const roles = r.roles || Array.from({ length: t.width }, () => "");
    el("vRead").innerHTML = `<div class="tw"><table class="rt ct"><tr>${roles.map((role, c) => `<th><span class="cn">Column ${c + 1}</span><select data-c="${c}">${V.ROLES.map(([id, name]) => `<option value="${id}"${id === role ? " selected" : ""}>${name}</option>`).join("")}</select></th>`).join("")}</tr>` +
      pick.map((i) => `<tr>${t.rows[i].map((cell) => `<td>${shown(cell)}</td>`).join("")}</tr>`).join("") + "</table></div>" +
      `<div class="pick rd">${r.orders && r.orders.length > 1 ? `<span>Dates</span><select id="vOrder">${r.orders.map((o) => `<option value="${o}"${o === r.order ? " selected" : ""}>${ORDERS[o]}</option>`).join("")}</select>` : ""}` +
      (t.excel ? "" : `<span>Encoding</span><select id="vEnc">${[["", "found by the tool"], ["utf-8", "UTF-8"], ["utf-16le", "UTF-16"], ["windows-1252", "Windows ANSI"]].map(([id, name]) => `<option value="${id}"${(T.forced.encoding || "") === id ? " selected" : ""}>${name}</option>`).join("")}</select>` +
      `<span>Separator</span><select id="vSep">${["", "semicolon", "comma", "tab", "bar"].map((id) => `<option value="${id}"${(T.forced.separator || "") === id ? " selected" : ""}>${id || "found by the tool"}</option>`).join("")}</select>`) +
      `<button class="btn sm" id="vAuto"${T.roles || T.forced.encoding || T.forced.separator ? "" : " hidden"}>Let the tool decide again</button><span class="hint">${plural(t.rows.length, "line")} in the file. A few are shown.</span></div>`;
  }
  // A text with its spaces at the start and the end made visible.
  function shown(text) {
    const lead = text.length - text.trimStart().length, tail = text.length - text.trimEnd().length;
    return text.trim() === "" ? "" : (lead ? '<span class="sp1">space</span>' : "") + esc(text.trim()) + (tail ? '<span class="sp1">space</span>' : "");
  }

  // ---------------------------------------------------------------- the report
  const KIND = { bad: "b", warn: "w", info: "a", good: "g" }, MARK = { found: "", differs: "w", wrong: "b", missing: "b" };
  const SIGN = { found: "✓", differs: "≈", wrong: "≠", missing: "✕" }, WORST = ["found", "differs", "wrong", "missing"];
  function readingLine() {
    const r = T.result, name = (role) => V.ROLES.find((x) => x[0] === role)[1];
    return `${T.table.excel ? "Read as an Excel file" : `Encoding ${T.table.encoding}, separator ${T.table.separator}`}, dates ${ORDERS[r.order]}. ` + r.roles.map((role, c) => (role ? `Column ${c + 1}: ${name(role)}` : "")).filter(Boolean).join(". ") + ".";
  }
  // bad: a step is missing or wrong. warn: a text differs, or the pairing is not certain. clean: nothing to look at.
  const state = (s) => (s.variable === null || s.rows.some((x) => x.verdict === "missing" || x.verdict === "wrong") ? "bad" : s.rows.some((x) => x.verdict === "differs" || x.step.failed) || s.unsure || s.weak ? "warn" : "clean");
  const isOpen = (s) => T.printing || (T.toggled.has(s.key) ? T.toggled.get(s.key) : state(s) !== "clean");
  function verdict(r) {
    const c = r.count, exact = c.found - c.differs, attention = c.missing + c.wrong;
    const title = attention ? `${c.found} of ${c.steps} test steps verified. ${attention} ${attention === 1 ? "needs" : "need"} attention.` : c.differs ? `All ${c.steps} test steps arrived in the HMI. ${c.differs} ${c.differs === 1 ? "has" : "have"} a different text.` : `All ${c.steps} test steps verified in the HMI.`;
    const parts = [[exact, "g", "exact"], [c.differs, "w", "with a different text"], [c.wrong, "b", "with another text"], [c.missing, "b", "missing"]].filter((x) => x[0]);
    return `<div class="verdict ${attention ? "b" : c.differs ? "w" : "g"}"><div class="vh">${title}</div>` +
      `<div class="bar">${[[exact, "g"], [c.differs, "w"], [attention, "b"]].filter((x) => x[0]).map(([n, k]) => `<i class="${k}" style="flex:${n}"></i>`).join("")}</div>` +
      `<div class="leg">${parts.map(([n, k, word]) => `<span><i class="dot ${k}"></i>${n} ${word}</span>`).join("")}<span class="on">${plural(r.signals.length, "signal")}</span></div></div>`;
  }
  // The panel: one row for each signal, one window for each value that was sent. Like the alarm panel of a control room.
  function panel(r) {
    const values = []; for (const s of r.signals) for (const x of s.rows) if (!values.includes(x.step.value)) values.push(x.step.value);
    const steps = Math.max(...r.signals.map((s) => s.rows.length)), byValue = values.length <= 8;
    if (!byValue && steps > 12) return "";
    const heads = byValue ? values : Array.from({ length: steps }, (_, k) => "Step " + (k + 1));
    let lastIed = null;
    const rows = r.signals.map((s) => {
      const cells = heads.map((h, k) => {
        const hit = byValue ? s.rows.filter((x) => x.step.value === h) : s.rows.slice(k, k + 1);
        if (!hit.length) return '<td><span class="win none" title="Not tested" aria-label="Not tested"></span></td>';
        const worst = hit.map((x) => x.verdict).sort((a, b) => WORST.indexOf(b) - WORST.indexOf(a))[0];
        const say = `${esc(s.short)}, ${esc(hit[0].step.value)}: ${V.VERDICT[worst]}`;
        return `<td><span class="win ${worst}" title="${say}" role="img" aria-label="${say}">${SIGN[worst]}</span></td>`;
      }).join("");
      const group = s.iedText && s.iedText !== lastIed && new Set(r.signals.map((x) => x.iedText)).size > 1 ? `<tr class="grp"><td colspan="${heads.length + 1}">${esc(s.iedText)}</td></tr>` : ""; lastIed = s.iedText;
      return `${group}<tr data-go="${esc(s.key)}"><th><button class="pb" title="Show the steps of ${esc(s.short)}">${esc(s.short)}</button></th>${cells}</tr>`;
    }).join("");
    return `<div class="card"><h3>Every signal, every value</h3><p class="hint">One row for each signal, one window for each value the test set sent. Choose a row to see its steps.</p>` +
      `<div class="tw pw"><table class="panel"><tr><th></th>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows}</table></div>` +
      `<div class="leg"><span><span class="win found">${SIGN.found}</span>Found</span><span><span class="win differs">${SIGN.differs}</span>Found, text differs</span><span><span class="win wrong">${SIGN.wrong}</span>Other text in HMI</span><span><span class="win missing">${SIGN.missing}</span>Missing in HMI</span></div></div>`;
  }
  function signalCard(s) {
    const r = T.result, ms = r.res < 1000, anyDelta = s.rows.some((x) => V.deltaText(x, r));
    const marks = [["missing", "missing", "b"], ["wrong", "other text", "b"], ["differs", "text differs", "w"]].map(([v, word, cls]) => { const n = s.rows.filter((x) => x.verdict === v).length; return n ? `<span class="vd ${cls}">${n} ${word}</span>` : ""; }).join("") || '<span class="vd">all found</span>';
    const pairing = s.variable === null ? "No HMI variable found" : `HMI variable <b>${esc(s.variable)}</b>`;
    const why = s.variable === null ? "" : `<p class="hint tip">Paired ${s.forced ? "by hand" : s.byIdent ? "by the IEC 61850 reference" : `because ${s.score} of ${s.of} steps agree`}.${s.forced ? "" : s.runner ? ` Next best HMI variable: ${esc(s.runner.variable)}, ${s.runner.score} of ${s.of}.` : " No other HMI variable fits any step."}${s.unsure ? ' <b class="warnt">The two are close. Check this pairing.</b>' : s.weak ? ' <b class="warnt">Only one step supports this pairing.</b>' : ""}</p>`;
    const rows = s.rows.map((x) => `<tr class="${x.verdict === "missing" ? "miss" : ""}"><td>${x.n}</td><td class="m">${V.clock(x.step.time, true)}</td><td>${esc(x.step.value)}${x.step.failed ? ' <span class="vd w">test set: not passed</span>' : ""}</td>` +
      (x.ev ? `<td class="m">${V.clock(x.ev.t, ms)}</td>${r.hasField ? `<td class="m">${isNaN(x.ev.field) ? "" : V.clock(x.ev.field, true)}</td>` : ""}<td>${shown(x.ev.text) || esc(x.ev.value)}</td>` : `<td class="none">no event</td>${r.hasField ? "<td></td>" : ""}<td class="none">no event</td>`) +
      `${anyDelta ? `<td>${V.deltaText(x, r)}</td>` : ""}<td><span class="vd ${MARK[x.verdict]}">${V.VERDICT[x.verdict]}</span></td></tr>`).join("");
    const extra = s.unexpected.length ? `<p class="hint tip">Other HMI events on this variable during the test: ${s.unexpected.map((e) => `${V.clock(e.t, ms)} ${esc(e.text.trim() || e.value)}`).join(", ")}.</p>` : "";
    const choose = `<div class="pick rd"><span>HMI variable</span><select data-key="${esc(s.key)}" aria-label="HMI variable of ${esc(s.short)}"><option value="">Let the tool decide</option>${r.variables.concat(s.variable !== null && !r.variables.includes(s.variable) ? [s.variable] : []).map((v) => `<option value="${esc(v)}"${s.forced && v === s.variable ? " selected" : ""}>${esc(v)}</option>`).join("")}</select><span class="hint">Change this only if the pairing is wrong.</span></div>`;
    return `<details class="sig2 ${state(s)}" id="sig-${r.signals.indexOf(s)}" data-key="${esc(s.key)}"${isOpen(s) ? " open" : ""}><summary><span class="sn">${esc(s.label)}</span><span class="sr">${esc(s.ref)}</span><span class="sv">${pairing}</span><span class="sx">${marks}</span></summary><div class="sb">` +
      `<div class="tw"><table class="rt"><tr><th>Step</th><th>Test set time (UTC)</th><th>Value sent</th><th>HMI time (HMI clock)</th>${r.hasField ? "<th>Field time in HMI</th>" : ""}<th>HMI text</th>${anyDelta ? "<th>Time difference</th>" : ""}<th>Result</th></tr>${rows}</table></div>${extra}${why}${choose}</div></details>`;
  }
  const FILTERS = [["all", "All", () => true], ["bad", "Missing or wrong", (s) => state(s) === "bad"], ["warn", "Text differs or to check", (s) => state(s) === "warn"], ["clean", "All found", (s) => state(s) === "clean"]];
  function signalList() {
    const r = T.result, q = T.query.trim().toLowerCase(), test = FILTERS.find((f) => f[0] === T.filter)[2];
    const list = T.printing ? r.signals : r.signals.filter((s) => test(s) && (!q || (s.label + " " + s.ref + " " + (s.variable || "")).toLowerCase().includes(q)));
    el("vFilters").innerHTML = FILTERS.map(([id, name, f]) => `<button data-f="${id}" class="${id === T.filter ? "a" : ""}" aria-pressed="${id === T.filter}">${name} <b>${r.signals.filter(f).length}</b></button>`).join("");
    el("vSigs").innerHTML = list.map(signalCard).join("") || '<p class="hint nosig">No signal fits this filter.</p>';
  }
  function report() {
    const r = T.result, today = new Date().toISOString().slice(0, 10), field = (id, label, value) => `<label class="fld"><span>${label}</span><input class="inp" id="${id}" value="${esc(value)}" autocomplete="off"></label>`;
    el("vRep").innerHTML = `<div class="ponly ph"><div class="pt1">Signal verification report</div><div class="pmeta" id="vMeta"></div></div>` + verdict(r) +
      `<div class="card"><h3>Findings</h3>${r.findings.map((f) => `<div class="find ${KIND[f.kind]}"><div><b>${f.raw !== undefined ? esc(f.title).replace("&quot;" + esc(f.raw) + "&quot;", () => "&quot;" + shown(f.raw) + "&quot;") : esc(f.title)}</b>${f.detail ? `<small>${esc(f.detail)}</small>` : ""}</div></div>`).join("")}` +
      `${r.warnings.map((w) => `<div class="find w"><div><b>${esc(w)}</b></div></div>`).join("")}</div>` + panel(r) +
      `<div class="card sonly"><h3>Details for the printed report</h3><p class="hint">Optional. They appear at the top of the PDF and in the Excel file. They stay in your browser.</p><div class="flds">${field("vStation", "Station or project", T.info.station)}${field("vTester", "Tested by", T.info.tester)}${field("vNote", "Note", T.info.note)}</div></div>` +
      `<div class="card"><h3>Files and test window</h3><div class="head"><div><span>Test record</span>${esc(T.recordName)}${T.record.software ? ", " + esc(source("testset").name.replace(/\s*\(.*/, "")) + " " + esc(T.record.software) : ""}</div><div><span>HMI event list</span>${esc(T.tableName)}, ${esc(source("hmi").name.replace(/\s*\(.*/, ""))}</div>` +
      `<div><span>Test window</span>Test set time (UTC): ${V.day(r.window.first)} ${V.clock(r.window.first)} to ${V.clock(r.window.last)}<br>HMI time: ${V.day(r.window.first + r.offset.ms)} ${V.clock(r.window.first + r.offset.ms)} to ${V.clock(r.window.last + r.offset.ms)}</div></div>` +
      `<p class="hint tip">How the HMI file was read: ${esc(readingLine())} Clock offset ${V.seconds(r.offset.ms)}. Time tolerance ${r.tol} s.${r.res >= 1000 ? " A time difference is shown only when it is more than 1 s after the offset is removed." : ""}</p></div>` +
      `<div class="shead"><h3>Results for each signal</h3><div class="seg flt sonly" id="vFilters"></div><input class="inp srch sonly" id="vSearch" placeholder="Search a signal" aria-label="Search a signal" value="${esc(T.query)}" autocomplete="off"></div><div id="vSigs"></div>` +
      `<div class="card lim"><h3>Limits of this report</h3><p class="hint">The report compares two files. It does not see the HMI screen. Times in the HMI list are compared after the clock offset is removed, so it cannot show a constant delay of the HMI. ` +
      `It was tested with real files for switch positions, and with made-up files for measurements, single points, failed steps and several IEDs. The column layout of the HMI file is worked out from its content. Check "How the HMI file was read" above when a result looks wrong.</p></div>` +
      `<div class="ponly sign"><div><span>Checked by</span></div><div><span>Date</span></div><div><span>Signature</span></div></div>`;
    el("vTitleSub").textContent = `Every value the test set sent, compared with what the HMI event list recorded. Made ${today}.`;
    signalList(); meta();
  }
  // The lines at the top of the printed report.
  function meta() {
    const rows = [["Station or project", T.info.station], ["Tested by", T.info.tester], ["Note", T.info.note], ["Report made", new Date().toISOString().slice(0, 10)]].filter((x) => x[1]);
    el("vMeta").innerHTML = rows.map(([k, v]) => `<div><span>${k}</span>${esc(v)}</div>`).join("");
  }
  function save(name, data, type) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  const info = () => ({ testName: T.recordName, hmiName: T.tableName, reading: readingLine(), ...T.info });

  async function example() {
    const get = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
    try {
      T.bytes = await get("examples/signal_verification/zenon/hmi_event_list_zenon.txt"); T.forced = {};
      T.table = V.SOURCES.hmi[0].readFile(T.bytes); T.tableName = "hmi_event_list_zenon.txt"; T.roles = null; T.order = null; T.stored = false;
      el("vHmiName").textContent = T.tableName; el("vHmiSel").selectedIndex = 0; el("vTsSel").selectedIndex = 0;
      setRecord(await V.SOURCES.testset[0].readFile(await get("examples/signal_verification/zenon/test_record_stationscout.xlsx")), "test_record_stationscout.xlsx");
    } catch (e) { say("The example files could not be loaded."); }
  }

  // ---------------------------------------------------------------- wiring
  for (const [side, id] of [["testset", "vTsSel"], ["hmi", "vHmiSel"]]) el(id).innerHTML = V.SOURCES[side].map((s) => `<option>${esc(s.name)}</option>`).join("");
  const hints = () => { el("vTsHint").textContent = source("testset").hint; el("vHmiHint").textContent = source("hmi").hint; el("vTsFile").accept = source("testset").accept; el("vHmiFile").accept = source("hmi").accept; el("vPaste").hidden = !source("testset").paste;
    // Each source may name the chapter of the demo video that shows how to make its file.
    for (const [id, s] of [["vTsVid", source("testset")], ["vHmiVid", source("hmi")]]) { el(id).textContent = s.videoText || ""; el(id).dataset.video = s.video || ""; }
    Videos.apply(el("v0")); };
  el("vTsSel").onchange = el("vHmiSel").onchange = hints; hints();
  el("vTsFile").onchange = (e) => { if (e.target.files[0]) loadRecord(e.target.files[0]); e.target.value = ""; };
  el("vHmiFile").onchange = (e) => { if (e.target.files[0]) loadTable(e.target.files[0]); e.target.value = ""; };
  el("vPaste").addEventListener("paste", (e) => {
    e.preventDefault(); const data = e.clipboardData;
    try { setRecord(source("testset").readPaste(data.getData("text/html"), data.getData("text/plain")), "Pasted test report"); } catch (err) { status("vTsSt", "The pasted content could not be read.", true); }
    el("vPaste").value = "";
  });
  el("vPaste").oninput = () => { el("vPaste").value = ""; };
  el("vTol").onchange = el("vRel").onchange = run;
  el("vReadToggle").onclick = (e) => { e.preventDefault(); T.open = el("vRead").hidden; reading(); };
  el("vRead").onchange = (e) => {
    if (e.target.dataset.c !== undefined) {
      const roles = (T.result.roles || Array.from({ length: T.table.width }, () => "")).slice(), c = +e.target.dataset.c, role = e.target.value;
      if (role) roles.forEach((x, i) => { if (x === role) roles[i] = ""; });
      roles[c] = role; T.roles = roles; T.stored = false; T.open = true; T.pairs = {}; run();
      if (T.result && !T.result.problem) keepMap();
    } else if (e.target.id === "vEnc" || e.target.id === "vSep") {
      T.forced = { encoding: el("vEnc").value || undefined, separator: el("vSep").value || undefined };
      T.table = source("hmi").readFile(T.bytes, T.forced); T.roles = null; T.order = null; T.stored = false; T.pairs = {}; T.open = true; run();
    } else if (e.target.id === "vOrder") { T.order = e.target.value; if (!T.roles) T.roles = T.result.roles.slice(); T.open = true; run(); if (!T.result.problem) keepMap(); }
  };
  el("vRead").onclick = (e) => { if (e.target.id === "vAuto") { T.roles = null; T.order = null; T.stored = false; T.forced = {}; T.table = source("hmi").readFile(T.bytes); try { localStorage.removeItem(mapKey()); } catch (err) { /* nothing stored */ } run(); } };
  el("vGo").onclick = () => show(1); el("vBack").onclick = () => show(0); el("vEx").onclick = example;
  el("vnav").onclick = (e) => { const s = e.target.closest(".step"); if (s) show(+s.dataset.k); };
  el("vRep").onchange = (e) => {
    const key = e.target.dataset.key; if (key === undefined) return;
    if (e.target.value) T.pairs[key] = e.target.value; else delete T.pairs[key];
    T.result = V.compare(T.record, T.table, opts()); report();
    const again = [...el("vRep").querySelectorAll("select[data-key]")].find((x) => x.dataset.key === key); if (again) { again.focus(); again.scrollIntoView({ block: "center" }); }
  };
  // Files can also be dropped on the page. An Excel file is the test record, a text file is the HMI event list.
  const drop = el("v0"), fits = (file, side) => source(side).accept.split(",").some((ext) => file.name.toLowerCase().endsWith(ext));
  window.addEventListener("dragover", (e) => { if (T.mode !== "verify") return; e.preventDefault(); drop.classList.add("drag"); });
  window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) drop.classList.remove("drag"); });
  window.addEventListener("drop", (e) => {
    if (T.mode !== "verify") return;
    e.preventDefault(); drop.classList.remove("drag"); show(0);
    for (const file of e.dataTransfer.files) { if (fits(file, "testset")) loadRecord(file); else if (fits(file, "hmi")) loadTable(file); else say(`${file.name} is not a file type this page reads.`); }
  });
  el("vRep").addEventListener("toggle", (e) => { const k = e.target.dataset && e.target.dataset.key; if (k && !T.printing) T.toggled.set(k, e.target.open); }, true);
  el("vRep").oninput = (e) => {
    if (e.target.id === "vSearch") { T.query = e.target.value; signalList(); }
    else if (e.target.id === "vStation" || e.target.id === "vTester" || e.target.id === "vNote") { T.info = { station: el("vStation").value, tester: el("vTester").value, note: el("vNote").value }; meta(); }
  };
  el("vRep").onclick = (e) => {
    const f = e.target.closest("[data-f]"), go = e.target.closest("[data-go]");
    if (f) { T.filter = f.dataset.f; signalList(); const b = el("vFilters").querySelector(`[data-f="${T.filter}"]`); if (b) b.focus(); }
    if (go) {                                   // from the panel to the steps of that signal
      T.filter = "all"; T.query = ""; el("vSearch").value = ""; T.toggled.set(go.dataset.go, true); signalList();
      const card = [...document.querySelectorAll("#vSigs details")].find((d) => d.dataset.key === go.dataset.go); if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  el("vPrint").onclick = () => window.print();
  // The printed report always holds every signal, with its steps, whatever filter is on the screen.
  window.addEventListener("beforeprint", () => { if (T.mode === "verify" && T.step === 1) { T.printing = true; signalList(); } });
  window.addEventListener("afterprint", () => { if (T.printing) { T.printing = false; signalList(); } });
  el("vCsv").onclick = () => save("signal_verification_report.csv", V.csv(V.reportTable(T.result)), "text/csv");
  el("vXlsx").onclick = () => save("signal_verification_report.xlsx", V.xlsxFile([["Summary", V.summaryTable(T.result, info())], ["Steps", V.reportTable(T.result)]]), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  document.querySelectorAll("#modes button").forEach((b) => (b.onclick = () => setMode(b.dataset.m)));
  el("wnV").onclick = (e) => { e.preventDefault(); el("wn").hidden = true; setMode("verify"); };
  window.addEventListener("hashchange", () => setMode(location.hash === "#verify" ? "verify" : "plan"));
  setMode(location.hash === "#verify" ? "verify" : "plan");
})();
