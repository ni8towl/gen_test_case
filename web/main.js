// Substation Test Toolkit: the page. The logic is in the engine folder. No file leaves the computer.
// This file is an ES module. index.html loads it. A page saved by a browser before the move loads it through app.js.
import * as Engine from "./engine/index.js";
import * as Model from "./plugin/model.js";

// web/build.py writes the version mark of the build here. The address this file was asked by carries the mark
// of the page that asked (main.js?v=...). When the two differ, the browser shows a saved copy of an older page
// with this newer file. The page is then loaded again, once for each build. If it is still the older copy, the
// Logic test starts anyway; if it cannot, the small script at the end of index.html says so.
const BUILD = "dev";
{
  const asked = new URL(import.meta.url).searchParams.get("v");
  let again = false;
  try {
    if (asked && asked !== BUILD && sessionStorage.getItem("logicTestBuild") !== BUILD) { sessionStorage.setItem("logicTestBuild", BUILD); again = true; }
  } catch (e) { /* no session storage: start with the page as it is */ }
  if (again) { window.logicTestReloading = true; location.reload(); throw new Error("The page is older than its files. It is loaded again."); }
}
const $ = (id) => document.getElementById(id);
const STEPS = ["Logic and signals", "Substation file", "Generate"];
const S = { smart: false, scd: null, n: 2, addr: ["", ""], out: "", cmd: "", type: 2, step: 0, scdOk: false, hasScd: false, parent: null, plan: null,
  // where each address came from ("manual", "codesys" or "scl"), and where the logic came from ("drawn", "plcopen file" or "scl file reference")
  src: { in: ["manual", "manual"], out: "manual", cmd: "manual", more: [] }, origin: "drawn", logicFile: null,
  // further outputs written by the same result as Output1 (EnaCls beside EnaOpn): Output2, Output3, ... (tiles "o2", "o3", ...)
  more: [],
  // the variable names of the logic file last loaded, while the logic is still that file's: {program, inputs, output, format}
  logic: null,
  // the BehaviorDescription of the SCD file that the logic belongs to, and what it says about each signal
  bd: null, alt: { in: [], out: "", more: [] }, note: { in: [], out: "", more: [] }, spec: { in: [], out: "", more: [] },
  // when several BehaviorDescriptions fit the logic (the same interlocking in several bays): their paths, and the one the user chose
  bdChoices: [], bdPick: null, bind: null, bindNeed: 0,
  // free: the user chose "New logic, not in the SCD file": no BehaviorDescription is bound, the addresses are typed
  free: false,
  // cmdOff: the user emptied the command on purpose (no command): no suggestion fills it
  cmdOff: false };

// ---------------------------------------------------------------- frame
function show(i) {
  S.step = i;
  for (let k = 0; k < 3; k++) $("p" + k).hidden = k !== i;
  $("nav").innerHTML = STEPS.map((name, k) =>
    `<div class="step ${k === i ? "on" : k < i ? "done" : ""}" data-k="${k}"><span class="n">${k < i ? "✓" : k + 1}</span>${name}</div>`).join("");
  say();
  if (i === 0) draw();
  if (i === 1) checkSignals();
  if (i === 2) { $("res").hidden = !S.plan; sizes(); }
}
function say(text, kind) {
  const m = $("m" + S.step);
  m.textContent = text || m.dataset.hint;
  m.className = "msg" + (text ? " " + (kind || "bad") : "");
}
function setMode(dark) {
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  $("owl").src = dark ? "assets/owl.png" : "assets/owl_light.png";
  try { localStorage.setItem("itg-mode", dark ? "dark" : "light"); } catch (e) { /* not stored */ }
  draw();
}

// ---------------------------------------------------------------- files
// Reads an XML file as text, in the encoding the file itself declares.
async function xmlText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let enc = "utf-8";
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) enc = "utf-16le";
  else if (bytes[0] === 0xFE && bytes[1] === 0xFF) enc = "utf-16be";
  else { const m = /encoding=["']([\w.-]+)["']/.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 200))); if (m) enc = m[1]; }
  try { return new TextDecoder(enc).decode(bytes); } catch (e) { return new TextDecoder().decode(bytes); }
}
// Runs a step of the logic. Returns {ok: result}, or {problem: text for the user}, or {error: text}.
function call(fn) {
  try { return { ok: fn() }; } catch (e) { return e instanceof Engine.PlanError || (e && e.name === "PlanError") ? { problem: e.message } : { error: e.message }; }
}

// ---------------------------------------------------------------- 1 logic and signals
// The diagram is a small editor. E holds it: gates, wires, what is selected and the view (pan and zoom).
const GATES = { AND: "and", OR: "or", XOR: "^", NAND: "and", NOR: "or", XNOR: "^", NOT: "" };
const NEGATED = { NAND: 1, NOR: 1, XNOR: 1, NOT: 1 };
const TX = 16, TW = 262, TH = 52, PITCH = 60, Y0 = 134, BW = 86, GMIN = TX + TW + 30;
const E = { gates: {}, wires: [], out: null, sel: null, seq: 0, typed: false, valid: false, drag: null, panMode: false, space: false, v: { x: 0, y: 0, k: 1 }, fitted: false };
const inId = (i) => "in" + i;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// The logic file of this page view: a project export can hold many logic blocks, one per function. It is kept in
// memory only (not with the saved work), so the list of blocks shows until the page is reloaded.
let LOGIC_FILE = null;
async function loadPlc(file) {
  const text = await xmlText(file), parsed = call(() => Engine.parse(text)), listed = parsed.ok ? call(() => Engine.logicBlocks(parsed.ok)) : parsed;
  const names = listed.ok || [];
  if (!names.length) {
    const r = !listed.ok ? listed : call(() => Engine.readPlc(parsed.ok));
    status("plcSt", "✕ not readable", true); LOGIC_FILE = null; blockList(); fnList();
    return say((r && r.problem) || "This file is not a PLCopen XML export.");
  }
  LOGIC_FILE = { name: file.name, doc: parsed.ok, names, all: call(() => Engine.readPlcAll(parsed.ok)).ok || [] }; FN_SEL.clear();
  // the first block that fits a BehaviorDescription of the SCD file, else the first block of the file
  // that can be tested; a broken block is shown first only when no block of the file can be tested
  // the function chosen in the list before the file came keeps its place, when a block of the file fits it
  const chosen = !S.free && (S.bd ? S.bd.key : S.bdPick), item = chosen && fnItems().flatMap((g) => g.bays.flatMap((b) => b.items)).find((x) => x.id === chosen);
  if (item && item.block) return useBlock(item.block, item.id);
  const fits = S.scd ? names.filter((n) => behaviorsOf(S.scd).some((b) => b.name.toUpperCase() === String(n).toUpperCase())) : [];
  const order = fits.concat(names.filter((n) => !fits.includes(n)));
  useBlock(order.find((n) => { const r = call(() => Engine.readPlc(parsed.ok, n)); return r.ok && !r.ok.unsupported.length; }) || order[0]);
}
// the list of the blocks of the file, when it holds more than one
function blockList() {
  const sel = $("blockSel"), many = LOGIC_FILE && LOGIC_FILE.names.length > 1;
  sel.hidden = !many; if (!many) return;
  // the block shown is selected only when the diagram holds a block of this file; else the list asks for one
  // (loaded: a block of this very file was read, not only one of a file with the same name)
  const cur = LOGIC_FILE.loaded && S.logic && S.logicFile === LOGIC_FILE.name && LOGIC_FILE.names.includes(S.logic.program) ? S.logic.program : null;
  sel.innerHTML = (cur ? "" : '<option value="">Choose a logic block</option>') + LOGIC_FILE.names.map((n) => `<option value="${esc(n)}"${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
  sel.setAttribute("aria-label", `Logic block (${LOGIC_FILE.names.length} in the file)`);
}
function useBlock(name, pick = null) {
  const file = { name: LOGIC_FILE.name }, many = LOGIC_FILE.names.length > 1;
  const r = call(() => Engine.readPlc(LOGIC_FILE.doc, name));
  if (!r.ok) { status("plcSt", "✕ not readable", true); blockList(); return say((many ? `The logic block ${name}: ` : "") + (r.problem || "This file is not a PLCopen XML export.")); }
  const plc = r.ok;
  if (plc.unsupported.length) {
    status("plcSt", "✕ not supported", true); blockList();
    return say((many ? `The logic block ${name} uses` : "This logic uses") + " parts the tool cannot test: " + plc.unsupported.join(", ") + ". It handles AND, OR, XOR and NOT.");
  }
  setTyped(false);
  S.n = plc.inputs.length; $("nSel").value = S.n;
  S.addr = plc.inputs.map((d) => d.address); S.out = plc.output.address; S.plan = null;
  S.src.in = plc.inputs.map((d) => d.source || "manual"); S.src.out = plc.output.source || "manual";
  const more = (plc.outputs || []).slice(1); S.more = more.map((d) => d.address); S.src.more = more.map((d) => d.source || "manual");
  status("plcSt", `✓ ${file.name}`);
  fromGraph(plc);
  $("formula").value = plc.formula; E.valid = true; S.origin = "plcopen file"; S.logicFile = file.name;
  S.logic = { program: plc.program || "", inputs: plc.inputs.map((d) => d.name), output: plc.output.name, outputs: (plc.outputs || [plc.output]).map((d) => d.name), format: plc.format || "PLCopen XML" }; S.bdPick = pick; S.bind = null; S.free = false; S.cmdOff = false;
  LOGIC_FILE.loaded = true; applyScl(); blockList(); fnList();
  say((many ? `The file holds ${LOGIC_FILE.names.length} logic blocks. This is ${plc.program}; choose another in the list. ` : "Logic read from the file. ") + (S.bd ? `Its signals come from the BehaviorDescription ${S.bd.name} of the SCD file. `
    : S.bdChoices.length > 1 ? `${S.bdChoices.length} functions of the SCD file fit it: choose the one to test in the list of functions. ` : plc.format ? "Its signals come from the SCD file, once it is loaded. " : "")
    + "You can change the logic in the diagram, then choose Validate.", "ok"); fit();
}
// turns the graph read from the file into editor gates and wires, with a first layout: the gates stand in columns,
// and no gate covers a wire that passes its column, so every wire can be followed by eye
function fromGraph(plc) {
  const g = plc.graph, names = plc.inputs.map((d) => d.name), idOf = {}, depth = {}, y = {};
  E.gates = {}; E.wires = []; E.out = null; E.sel = null; E.seq = 0;
  for (const [k, nm] of Object.entries(g.in_ids)) { idOf[k] = inId(Math.max(0, names.indexOf(nm))); y[k] = inY(Math.max(0, names.indexOf(nm))); }
  const dep = (k) => (k in g.in_ids) ? 0 : (depth[k] ??= 1 + Math.max(0, ...g.block_inputs[k].map(([r]) => dep(r))));
  const blocks = Object.keys(g.blocks); blocks.forEach(dep);
  const maxd = Math.max(0, ...Object.values(depth)), at = (d) => blocks.filter((k) => depth[k] === d);
  // how far each source runs: without a negation up to column "direct", and to a NOT gate in each column of "nots"
  const runs = {}, run = (r) => (runs[r] ??= { direct: 0, nots: new Set() });
  for (const b of blocks) for (const [r, neg] of g.block_inputs[b]) { if (neg) run(r).nots.add(depth[b]); else run(r).direct = Math.max(run(r).direct, depth[b]); }
  run(g.out_src).direct = maxd + 1;
  const reach = (r) => Math.max(runs[r].direct, ...runs[r].nots);
  // the free place nearest to the one wanted: h high, clear of the rows of the passing wires and of the boxes already there
  const place = (want, h, rows, boxes, top, also = () => true) => {
    const free = (c) => c - h / 2 >= top && rows.every((q) => Math.abs(q - c) >= h / 2 + 8) && boxes.every((q) => Math.abs(q.y - c) >= (h + q.h) / 2 + 6) && also(c);
    for (let k = 0; ; k++) for (const c of [want + k, want - k]) if (free(c)) return c;
  };
  const mean = (b) => g.block_inputs[b].reduce((a, [r]) => a + y[r], 0) / Math.max(g.block_inputs[b].length, 1);
  let x = TX + TW;                                                     // the right edge of the column before
  for (let d = 1; d <= maxd; d++) {
    const before = Object.keys(runs).filter((r) => dep(r) < d), boxes = [], nots = {}, notBoxes = [];
    for (const r of before.filter((r) => runs[r].nots.has(d)).sort((p, q) => y[p] - y[q])) {
      const rows = before.filter((q) => runs[q].direct >= d || [...runs[q].nots].some((n) => n > d)).map((q) => y[q]);
      nots[r] = place(y[r], 30, rows, notBoxes, 84); notBoxes.push({ y: nots[r], h: 30 });
    }
    const ending = at(d).flatMap((b) => g.block_inputs[b].map(([r, neg]) => (neg ? nots[r] : y[r])));
    for (const b of at(d).sort((p, q) => mean(p) - mean(q))) {
      const h = Math.max(46, 18 * g.block_inputs[b].length + 14);
      // a pin stands on the row of its own wire or clear of the rows of the others that end in this column
      const own = g.block_inputs[b].map(([r, neg]) => (neg ? nots[r] : y[r])).sort((p, q) => p - q);
      const pins = (c) => own.every((o, j) => ending.every((q) => q === o || Math.abs(c - h / 2 + (j + 1) * h / (own.length + 1) - q) >= 4));
      y[b] = place(mean(b), h, before.filter((r) => reach(r) > d).map((r) => y[r]), boxes, 100, pins); boxes.push({ y: y[b], h });
    }
    // the gates of the column, then their wires; the lanes the wires turn in decide the room in front of them
    const notId = {}, made = at(d).sort((p, q) => y[p] - y[q]);
    for (const r of Object.keys(nots)) { notId[r] = addGate("NOT", 0, nots[r]); E.wires.push({ from: idOf[r], to: notId[r] }); }
    for (const b of made) {
      idOf[b] = addGate(g.blocks[b].toUpperCase(), 0, y[b]);
      for (const [r, neg] of g.block_inputs[b]) E.wires.push({ from: neg ? notId[r] : idOf[r], to: idOf[b] });
    }
    const room = (ids) => 9 * Math.max(0, laneCount(ids) - 1), notIds = Object.values(notId), gateIds = made.map((b) => idOf[b]);
    const inFront = notIds.length ? 40 + room(notIds) + 50 : 0, left = x + Math.max(d === 1 ? 96 : 150 - BW, inFront + 40 + room(gateIds));
    for (const id of notIds) E.gates[id].x = left - 40 - room(gateIds) - 50;
    for (const id of gateIds) E.gates[id].x = left;
    x = left + BW;
  }
  E.wires.push({ from: idOf[g.out_src], to: "out" });
}
// The lanes in which the wires into a column of gates turn up or down. A wire from above turns before those over it, a wire
// from below before those under it, and each gate has lanes of its own, so no two of these wires share a vertical part.
// A wire that comes in straight needs no lane.
const pinY = (id, j, k) => E.gates[id].y - gateH(id) / 2 + (j + 1) * gateH(id) / (k + 1);
function lanesOf(id) {
  const ys = sources(id).map((q) => pos(q).y), dir = ys.map((v, j) => Math.sign(Math.round(pinY(id, j, ys.length) - v)));
  return dir.map((v, j) => (v ? dir.filter((q, i) => q === v && (v > 0 ? i < j : i > j)).length : -1));
}
const laneCount = (ids) => ids.reduce((a, id) => a + Math.max(-1, ...lanesOf(id)) + 1, 0);
function addGate(type, x, y) {
  const id = "g" + (++E.seq), n = Object.values(E.gates).filter((q) => q.type === type).length + 1;
  E.gates[id] = { type, x, y, name: type + n, w: type === "NOT" ? 50 : BW };
  return id;
}
function setTyped(on) {
  E.typed = on;
  $("formula").readOnly = !on;
  $("manual").textContent = on ? "Use the diagram" : "Type the formula";
  for (const id of ["chips", "chipLab", "del", "clear", "val"]) $(id).style.visibility = on ? "hidden" : "";
  scdLine(); // the line names "the drawing" or "the formula"
}
function setN(n) {
  S.n = n; S.plan = null;
  S.addr = Array.from({ length: n }, (_, i) => S.addr[i] || "");
  S.src.in = Array.from({ length: n }, (_, i) => S.src.in[i] || "manual");
  E.wires = E.wires.filter((w) => !(w.from.startsWith("in") && +w.from.slice(2) >= n));
  changed();
  if (E.typed) $("formula").value = Array.from({ length: n }, (_, i) => "Input" + (i + 1)).join(" or ");
}
function changed() { E.valid = false; S.plan = null; S.origin = "drawn"; S.logicFile = null; dropLogicLink(); applyScl(); blockList(); if (!E.typed) $("formula").value = ""; draw(); }
function logicOk() {
  if (!E.typed && !E.valid && !validate()) return false;
  const problem = Engine.checkFormula($("formula").value, S.n);
  if (problem) { say(problem); return false; }
  return true;
}
function status(id, text, bad) { $(id).textContent = text; $(id).className = "st" + (bad ? " bad" : ""); }

// ---------------------------------------------------------------- checking the diagram
function sources(id) { return E.wires.filter((w) => w.to === id).map((w) => w.from).sort((a, b) => pos(a).y - pos(b).y); }
function reaches(from, target, seen = new Set()) {
  if (from === target) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  return E.wires.some((w) => w.from === from && reaches(w.to, target, seen));
}
function expr(id) {
  if (id.startsWith("in")) return "Input" + (+id.slice(2) + 1);
  const g = E.gates[id], parts = sources(id).map(expr);
  if (g.type === "NOT") return `(not ${parts[0]})`;
  const core = parts.join(` ${GATES[g.type]} `);
  return NEGATED[g.type] ? `(not (${core}))` : `(${core})`;
}
function validate() {
  const bad = [];
  for (let i = 0; i < S.n; i++) if (!E.wires.some((w) => w.from === inId(i))) bad.push(`Input${i + 1} is not connected to a gate or to Output1.`);
  for (const [id, g] of Object.entries(E.gates)) {
    const k = sources(id).length;
    if (g.type === "NOT" ? k !== 1 : k < 2) bad.push(g.type === "NOT" ? `${g.name} needs one input.` : `${g.name} needs at least two inputs.`);
    if (!E.wires.some((w) => w.from === id)) bad.push(`${g.name} is not connected to another gate or to Output1.`);
    else if (!reaches(id, "out")) bad.push(`${g.name} does not lead to Output1.`);
  }
  const outs = E.wires.filter((w) => w.to === "out");
  if (outs.length !== 1) bad.push("Connect one gate or one input to Output1.");
  for (let i = 0; i < S.n && !bad.length; i++) if (!reaches(inId(i), "out")) bad.push(`Input${i + 1} does not lead to Output1.`);
  if (bad.length) { E.valid = false; $("formula").value = ""; say(bad.slice(0, 3).join(" ") + (bad.length > 3 ? ` And ${bad.length - 3} more.` : "")); return false; }
  $("formula").value = expr(outs[0].from); E.valid = true;
  const n = Object.keys(E.gates).length;
  say(`The logic is valid: ${S.n} input${S.n !== 1 ? "s" : ""}, ${n} gate${n !== 1 ? "s" : ""}. The formula is updated.`, "ok");
  return true;
}

// ---------------------------------------------------------------- drawing the diagram
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function inY(i) { return Y0 + PITCH * i; }
// Output1 places itself to the right of the gates until the user moves it; then it stays where it was put.
function outX() { return E.out ? E.out.x : Math.max(TX + TW + 380, ...Object.values(E.gates).map((g) => g.x + g.w + 70)); }
function outY() { return E.out ? E.out.y : Math.max(170, (inY(0) + inY(S.n - 1)) / 2); }
function world() { return { w: Math.max(outX() + TW, TX + TW + 380, ...Object.values(E.gates).map((g) => g.x + g.w + 40)) + 16, h: Math.max(inY(S.n - 1) + 46, moreY(S.more.length - 1) + 46, ...Object.values(E.gates).map((g) => g.y + 60)) }; }
function gateH(id) { return E.gates[id].type === "NOT" ? 30 : Math.max(46, 18 * sources(id).length + 14); }
function pos(id) {                      // where a wire leaves this node
  if (id.startsWith("in")) return { x: TX + TW, y: inY(+id.slice(2)) };
  const g = E.gates[id]; return { x: g.x + g.w, y: g.y };
}
// a signal of the BehaviorDescription whose logical node is specified for the function but not placed in an IED yet:
// it has no IEC 61850 address yet, only its data reference (XSWI11.Pos.stVal), which the tile shows in grey
// a further output: tile "o2" is Output2, S.more[0]
const isMore = (sig) => /^o\d+$/.test(String(sig)), moreAt = (sig) => +String(sig).slice(1) - 2;
const specOf = (sig) => (sig === "out" ? S.spec.out : isMore(sig) ? S.spec.more[moreAt(sig)] : String(sig).startsWith("in") ? S.spec.in[+String(sig).slice(2)] : "") || "";
// where the further output tiles sit: under Output1, one tile row apart
const moreY = (k) => outY() + (k + 1) * (TH + 14);
// where an address came from, beside the role of its tile
const FROM = (address, src) => (!address || !address.trim() ? "" : src === "scl" ? " · SCD file" : src === "codesys" ? " · logic file" : "");
function tile(sig, x, y, name, role, col, value, off) {
  const gate = css("--gate"), strong = css("--strong"), text = css("--text"), line = css("--line");
  return `<g${sig === "out" ? ' data-node="out" class="outtile"' : ""}><rect x="${x}" y="${y - TH / 2}" width="${TW}" height="${TH}" rx="8" fill="${gate}" stroke="${line}"/>
<rect x="${x}" y="${y - TH / 2}" width="6" height="${TH}" rx="3" fill="${col}"/>
<text x="${x + 16}" y="${y - 11}" font-size="12" font-weight="700" fill="${strong}">${name}</text><text x="${x + TW - 10}" y="${y - 11}" text-anchor="end" font-size="11" fill="${text}" data-role="${sig}">${role}</text>
<foreignObject x="${x + 14}" y="${y - 5}" width="${TW - 24}" height="26"><input xmlns="http://www.w3.org/1999/xhtml" class="ti" data-sig="${sig}" value="${esc(value)}" spellcheck="false" placeholder="${off ? "not used" : specOf(sig) ? esc(specOf(sig)) + " · not in an IED yet" : "type the IEC 61850 address"}"${off ? " disabled" : ""}></foreignObject></g>`;
}
function draw() {
  const box = $("draw"); if (!box || !box.clientWidth) return;
  if (!E.fitted) { E.fitted = true; return fit(); }
  const cw = box.clientWidth, ch = box.clientHeight, v = E.v, wd = world(), X = outX(), Y = outY();
  const line = css("--accent"), strong = css("--strong"), text = css("--text"), gate = css("--gate"), field = css("--field"), sel = "#F97316";
  const act = document.activeElement, keep = act && act.dataset && act.dataset.sig ? { sig: act.dataset.sig, a: act.selectionStart, b: act.selectionEnd } : null;
  let s = `<defs><marker id="ah" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="${line}"/></marker><marker id="ahs" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="${sel}"/></marker></defs>`;
  // command lane
  s += `<rect x="8" y="10" width="${wd.w - 16}" height="64" rx="10" fill="${css("--side")}"/><text x="24" y="38" font-size="12" font-weight="700" fill="${strong}">Command signal (optional)</text>
<text x="24" y="56" font-size="11.5" fill="${text}">${S.type === 2 ? "Type the address in the Send1 tile. Leave it empty for no command." : "Not used for the single point signal type."}</text>`;
  s += tile("cmd", wd.w - TW - 16, 42, "Send1", cmdRole(), css("--cmd"), S.type === 2 ? S.cmd : "", S.type !== 2);
  s += `<circle cx="${TX + 6}" cy="92" r="5" fill="${css("--in")}"/><text x="${TX + 18}" y="96" font-size="12" font-weight="700" fill="${strong}">Control signals</text><text x="${TX + 118}" y="96" font-size="11.5" fill="${text}">the tool changes these</text>`;
  s += `<circle cx="${X + 6}" cy="${Y - 44}" r="5" fill="#10B981"/><text x="${X + 18}" y="${Y - 40}" font-size="12" font-weight="700" fill="${strong}">Assess signal</text><text x="${X + 106}" y="${Y - 40}" font-size="11.5" fill="${text}">the tool checks this</text>`;
  const first = {};                       // the first lane of each gate, after those of the gates over it in the same column
  if (!E.typed) E.wires.forEach((w, i) => {
    const a = pos(w.from); let bx, by;
    if (w.to === "out") { bx = X; by = Y; }
    else { const g = E.gates[w.to], src = sources(w.to), h = gateH(w.to), j = src.indexOf(w.from); bx = g.x; by = g.y - h / 2 + (j + 1) * h / (src.length + 1); }
    const turn = w.to === "out" ? 0 : (first[w.to] ??= laneCount(Object.keys(E.gates).filter((q) => E.gates[q].x === E.gates[w.to].x && (E.gates[q].y < E.gates[w.to].y))))
      + Math.max(0, lanesOf(w.to)[sources(w.to).indexOf(w.from)]);
    const mx = Math.max(a.x + 14, bx - 20 - 9 * turn), on = E.sel === "w" + i;
    const d = bx - a.x >= 28 ? `M${a.x},${a.y} H${mx} V${by} H${bx}` : `M${a.x},${a.y} h14 V${(a.y + by) / 2 + 30} H${bx - 14} V${by} H${bx}`;
    s += `<path d="${d}" fill="none" stroke="${on ? sel : line}" stroke-width="${on ? 3 : 2}" stroke-linejoin="round" marker-end="url(#${on ? "ahs" : "ah"})"/><path class="hit" data-wire="${i}" d="${d}" fill="none" stroke="transparent" stroke-width="14"/>`;
  });
  const port = (id, x, y) => E.typed ? "" : `<circle class="port" data-port="${id}" cx="${x}" cy="${y}" r="6.5" fill="${field}" stroke="${line}" stroke-width="2"/>`;
  for (let i = 0; i < S.n; i++) s += tile(inId(i), TX, inY(i), "Input" + (i + 1), "Control" + FROM(S.addr[i], S.src.in[i]), css("--in"), S.addr[i] || "") + port(inId(i), TX + TW, inY(i));
  s += tile("out", X, Y, "Output1", "Assess" + FROM(S.out, S.src.out), "#10B981", S.out);
  // a further output takes the same result as Output1: it hangs from Output1 by a thin line, with no port of its own
  S.more.forEach((a, k) => { s += `<path d="M${X + 3},${Y + TH / 2} V${moreY(k)} H${X}" fill="none" stroke="${line}" stroke-width="1.5" stroke-dasharray="3 3"/>`
    + tile("o" + (k + 2), X, moreY(k), "Output" + (k + 2), "Same result" + FROM(a, S.src.more[k]), "#10B981", a); });
  if (E.typed) s += `<text x="${(TX + TW + X) / 2}" y="${Y}" text-anchor="middle" font-size="13" fill="${text}">The formula is typed by hand. To draw it, choose "Use the diagram".</text>`;
  else for (const [id, g] of Object.entries(E.gates)) {
    const h = gateH(id), base = g.type.replace(/^N(?=AND|OR)/, "").replace("XNOR", "XOR");
    const col = E.sel === id ? sel : css({ AND: "--and", OR: "--or", XOR: "--xor", NOT: "--strong" }[base] || "--strong");
    s += `<g class="gate" data-node="${esc(id)}"><rect x="${g.x}" y="${g.y - h / 2}" width="${g.w}" height="${h}" rx="8" fill="${gate}" stroke="${col}" stroke-width="${E.sel === id ? 3 : 2}"/><text x="${g.x + g.w / 2}" y="${g.y + 4}" text-anchor="middle" font-size="${g.type === "NOT" ? 11 : 13}" font-weight="700" fill="${strong}">${esc(g.name)}</text></g>` + port(id, g.x + g.w, g.y);
  }
  if (E.drag && E.drag.wire) s += `<path d="M${E.drag.x0},${E.drag.y0} L${E.drag.x},${E.drag.y}" stroke="${sel}" stroke-width="2" fill="none" pointer-events="none"/>`;
  box.innerHTML = `<svg id="svg" class="${E.drag && E.drag.pan ? "panning" : ""}" viewBox="${v.x} ${v.y} ${cw / v.k} ${ch / v.k}" font-family="Inter, Segoe UI, sans-serif">${s}</svg>`;
  $("zl").textContent = Math.round(v.k * 100) + "%";
  if (keep) { const el = box.querySelector(`[data-sig="${keep.sig}"]`); if (el && !el.disabled) { el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch (e) { /* not a text field */ } } }
}
// ---------------------------------------------------------------- view: zoom, pan, fit
function fit() {
  const box = $("draw"); if (!box.clientWidth) return;
  const wd = world(), k = Math.max(0.3, Math.min(1.25, (box.clientWidth - 16) / wd.w, (box.clientHeight - 16) / wd.h));
  E.v = { k, x: (wd.w - box.clientWidth / k) / 2, y: (wd.h + 10 - box.clientHeight / k) / 2 };
  E.fitted = true; draw();
}
function zoom(f, cx, cy) {                // cx, cy: the point of the diagram that stays in place
  const v = E.v, k = Math.max(0.3, Math.min(2.5, v.k * f)), box = $("draw");
  if (cx === undefined) { cx = v.x + box.clientWidth / v.k / 2; cy = v.y + box.clientHeight / v.k / 2; }
  E.v = { k, x: cx - (cx - v.x) * v.k / k, y: cy - (cy - v.y) * v.k / k }; draw();
}
function pt(e) {
  const svg = $("svg"), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y };
}
function nodeAt(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest("[data-node]") ? el.closest("[data-node]").dataset.node : null; }
function connect(from, to) {
  if (!to || from === to || to.startsWith("in")) return;
  if (E.wires.some((w) => w.from === from && w.to === to)) return;
  if (to !== "out" && reaches(to, from)) return say("That connection would make a loop.");
  if (to === "out") E.wires = E.wires.filter((w) => w.to !== "out");
  if (to !== "out" && E.gates[to].type === "NOT") E.wires = E.wires.filter((w) => w.to !== to);
  E.wires.push({ from, to }); say(); changed();
}
function removeSelected() {
  if (!E.sel) return say("Click a line or a gate first.");
  if (E.sel[0] === "w") E.wires.splice(+E.sel.slice(1), 1);
  else { E.wires = E.wires.filter((w) => w.from !== E.sel && w.to !== E.sel); delete E.gates[E.sel]; }
  E.sel = null; say(); changed();
}
const cmdRole = () => "Command" + (S.cmd.trim() && S.src.cmd === "scl" ? " · suggested by the SCD file" : FROM(S.cmd, S.src.cmd));
function setSignal(sig, value) {
  if (sig === "out") { S.out = value; S.src.out = "manual"; suggestCmd(); showCmd(); }
  // an empty command typed by the user is the user's choice: no command, and nothing is suggested in its place
  else if (sig === "cmd") { S.cmd = value; S.src.cmd = "manual"; S.cmdOff = !value.trim(); }
  else if (isMore(sig)) { S.more[moreAt(sig)] = value; S.src.more[moreAt(sig)] = "manual"; }
  else { S.addr[+sig.slice(2)] = value; S.src.in[+sig.slice(2)] = "manual"; }
  S.plan = null;
}
function wireEditor() {
  const box = $("draw");
  box.addEventListener("input", (e) => { if (e.target.dataset.sig) setSignal(e.target.dataset.sig, e.target.value); });
  box.addEventListener("pointerdown", (e) => {
    const t = e.target; if (!$("svg") || t.tagName === "INPUT") return;
    if (document.activeElement && document.activeElement.tagName === "INPUT") document.activeElement.blur();
    const pan = () => { E.drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: E.v.x, vy: E.v.y }; };
    if (e.button === 1 || E.panMode || E.space) pan();
    else if (e.button !== 0) return;
    else if (t.dataset.port !== undefined) { const a = pos(t.dataset.port); E.drag = { wire: t.dataset.port, x0: a.x, y0: a.y, ...pt(e) }; }
    else if (t.dataset.wire !== undefined) { E.sel = "w" + t.dataset.wire; }
    else if (t.closest(".outtile")) { const p = pt(e); E.drag = { out: true, dx: p.x - outX(), dy: p.y - outY() }; }
    else if (t.closest(".gate")) { const id = t.closest(".gate").dataset.node, p = pt(e), g = E.gates[id]; E.sel = id; E.drag = { move: id, dx: p.x - g.x, dy: p.y - g.y }; }
    else { E.sel = null; pan(); }
    e.preventDefault(); draw();
  });
  window.addEventListener("pointermove", (e) => {
    const d = E.drag; if (!d || !$("svg")) return;
    if (d.chip) {                                    // a gate dragged in from the list
      const r = box.getBoundingClientRect();
      if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const p = pt(e), id = addGate(d.chip, p.x - 43, p.y); E.sel = id; E.drag = { move: id, dx: E.gates[id].w / 2, dy: 0 }; changed(); }
      return;
    }
    if (d.pan) { E.v.x = d.vx - (e.clientX - d.sx) / E.v.k; E.v.y = d.vy - (e.clientY - d.sy) / E.v.k; return draw(); }
    const p = pt(e);
    if (d.wire) { d.x = p.x; d.y = p.y; }
    else if (d.out) E.out = { x: Math.max(GMIN, p.x - d.dx), y: Math.max(126, p.y - d.dy) };
    else if (d.move) { const g = E.gates[d.move]; g.x = Math.max(GMIN, p.x - d.dx); g.y = Math.max(100, p.y - d.dy); }
    draw();
  });
  window.addEventListener("pointerup", (e) => {
    const d = E.drag; E.drag = null; if (!d) return;
    if (d.chip) { const k = Object.keys(E.gates).length; E.sel = addGate(d.chip, GMIN + 60 + (k % 3) * 110, 130 + (k % 5) * 56); changed(); }
    else if (d.wire) connect(d.wire, nodeAt(e));
    draw();
  });
  box.addEventListener("wheel", (e) => { if (!$("svg")) return; e.preventDefault(); const p = pt(e); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y); }, { passive: false });
  box.addEventListener("auxclick", (e) => e.preventDefault());
  window.addEventListener("keydown", (e) => {
    const typing = ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName) || $("pmain").hidden || !$("fb").hidden || !$("wn").hidden;
    if ((e.key === "Delete" || e.key === "Backspace") && E.sel && !typing) { e.preventDefault(); removeSelected(); }
    if (e.key === " " && !typing && S.step === 0) { E.space = true; e.preventDefault(); }
  });
  window.addEventListener("keyup", (e) => { if (e.key === " ") E.space = false; });
  window.addEventListener("resize", () => { if (S.step === 0) draw(); });
  $("chips").innerHTML = Object.keys(GATES).map((g) => `<span class="chip" data-g="${g}">${g}</span>`).join("");
  $("chips").addEventListener("pointerdown", (e) => { if (e.target.dataset.g) { E.drag = { chip: e.target.dataset.g }; e.preventDefault(); } });
  $("del").onclick = removeSelected; $("val").onclick = validate;
  $("clear").onclick = () => { E.gates = {}; E.wires = []; E.out = null; E.sel = null; E.seq = 0; say(); changed(); };
  $("zi").onclick = () => zoom(1.2); $("zo").onclick = () => zoom(1 / 1.2); $("zf").onclick = fit;
  $("zp").onclick = () => { E.panMode = !E.panMode; $("zp").classList.toggle("a", E.panMode); };
}
function setType(t) {
  S.type = t; S.plan = null; suggestCmd();
  document.querySelectorAll("#seg button").forEach((b) => b.classList.toggle("a", +b.dataset.t === t));
  draw();
}
function signals() {
  return { inputs: S.addr.slice(0, S.n).map((a) => a.trim()), assess: S.out.trim(), more: S.more.map((a) => a.trim()), command: S.type === 2 && S.cmd.trim() ? S.cmd.trim() : null };
}
// The same signals in the form of the engine's signal model, each with the source of its address.
function planSignals() {
  const g = signals();
  return {
    control: g.inputs.map((address, i) => Engine.makeSignal({ role: "control", variable: "Input" + (i + 1), address, source: S.src.in[i] })),
    assess: Engine.makeSignal({ role: "assess", variable: "Output1", address: g.assess, source: S.src.out }),
    command: g.command ? Engine.makeSignal({ role: "command", variable: "Send1", address: g.command, source: S.src.cmd }) : null,
    assessMore: g.more.map((address, k) => Engine.makeSignal({ role: "assess", variable: "Output" + (k + 2), address, source: S.src.more[k] })),
  };
}
function goSignal(sig) {
  show(0); fit();
  const el = $("draw").querySelector(`[data-sig="${sig}"]`); if (el) { el.focus(); el.select(); }
}

// ---------------------------------------------------------------- 2 substation file: every signal is checked
async function loadScd(file) {
  const text = await xmlText(file), r = call(() => Engine.parse(text));
  S.scd = r.ok || null; S.hasScd = true; S.plan = null; S.free = false; S.cmdOff = false; FN_SEL.clear(); $("scdName").textContent = file.name; HOST.inUse = false; hostNote(); applyScl(); checkSignals();
  if (S.step === 0) { draw(); S.bd ? say(`SCD file read. The signals come from its BehaviorDescription ${S.bd.name}.`, "ok") : say(); }
}
// The line under the first toolbar: what the SCD file says about the logic, so the user sees it while drawing or
// importing, whichever file comes first. The SCD file of a function modelling tool holds the functions, their
// BehaviorDescription and the bindings of its variables, but not the gates: those come from the logic file.
const BEHAVIORS = new WeakMap();
function behaviorsOf(doc) {
  if (!BEHAVIORS.has(doc)) { const r = call(() => Engine.readBehaviors(doc)); BEHAVIORS.set(doc, r.ok || []); }
  return BEHAVIORS.get(doc);
}
// a binding waits: its BehaviorDescription has another number of inputs than the logic
const waitText = (what) => { const b = behaviorsOf(S.scd).find((x) => x.id === S.bind.key);
  return `The BehaviorDescription <b>${esc(b ? b.name : S.bind.key)}</b> has ${S.bindNeed} input${S.bindNeed !== 1 ? "s" : ""}, and ${what} has ${S.n}. Set Inputs to ${S.bindNeed} to use its signals.`; };
// an entry of the choice list: the BehaviorDescription and its variables, in the order they take the tiles
const optionText = (id) => { const b = S.scd && behaviorsOf(S.scd).find((x) => x.id === id);
  return b ? `${b.name} (${b.path}): ${b.inputs.map((v) => v.varName).join(", ")}; output ${b.outputs.map((v) => v.varName).join(", ")}` : id; };
// The functions of the SCD file, grouped by voltage level and bay: choosing one takes its BehaviorDescription and,
// when the logic file holds a block that fits it, that block. A function with no block is drawn by the user.
// "New logic, not in the SCD file" binds nothing: the user draws the logic and types the addresses.
const FN_STATE = { ready: ["Ready", "ok"], addresses: ["Addresses missing", "warn"], problem: ["Cannot be tested", "bad"], nologic: ["No logic block", "none"] };
// the blocks behind the list: those of the logic file, or, when the work was taken up again in an editor (the logic
// file itself is not kept), the logic in use, so its function is not shown without its block
function fnBlocks() {
  if (LOGIC_FILE) return LOGIC_FILE.all;
  const lg = S.logic;
  return lg ? [{ program: lg.program, problem: "", logic: { program: lg.program, inputs: lg.inputs.map((name) => ({ name })), output: { name: lg.output },
    outputs: (lg.outputs || [lg.output]).map((name) => ({ name })), unsupported: [] } }] : [];
}
// worked out again only when the SCD file, the logic file or the logic in use changes, not on every edit
let FN_CACHE = { key: null, value: [] };
function fnItems() {
  if (!S.scd) return [];
  const blocks = fnBlocks(), key = [S.scd, LOGIC_FILE, LOGIC_FILE ? "" : JSON.stringify(S.logic)];
  if (FN_CACHE.key && FN_CACHE.key.every((k, i) => k === key[i])) return FN_CACHE.value;
  FN_CACHE = { key, value: call(() => Engine.functionList(behaviorsOf(S.scd), blocks)).ok || [] };
  return FN_CACHE.value;
}
function fnList() {
  const card = $("fnCard"), groups = fnItems(), count = groups.reduce((n, g) => n + g.bays.reduce((m, b) => m + b.items.length, 0), 0);
  card.hidden = !count; if (!count) return;
  const find = $("fnFind").value.trim().toLowerCase(), cur = S.free ? "" : S.bd ? S.bd.key : "";
  const hit = (g, b, it) => !find || [g.voltageLevel, b.bay, it.name, it.where, it.block || "", FN_STATE[it.state][0]].some((t) => t.toLowerCase().includes(find));
  let html = "", shown = 0, ready = 0;
  for (const g of groups) {
    let part = "";
    for (const b of g.bays) {
      const rows = b.items.filter((it) => hit(g, b, it));
      ready += b.items.filter((it) => it.state === "ready").length;
      if (!rows.length) continue;
      shown += rows.length;
      part += `<div class="fnbay">${esc(b.bay ? "Bay " + b.bay : "Not in a bay")}</div>` + rows.map((it) => {
        const [label, kind] = FN_STATE[it.state];
        // a tick puts a ready function in the plan for many functions
        const can = it.state === "ready" && !!LOGIC_FILE;
        return `<div class="fnline"><input type="checkbox" class="fnsel" data-sel="${esc(it.id)}"${can ? "" : " disabled"}${can && FN_SEL.has(it.id) ? " checked" : ""} aria-label="Put ${esc(it.name)} of ${esc(b.bay || "no bay")} in the plan for many functions">`
          + `<button class="fnrow${it.id === cur ? " on" : ""}" aria-pressed="${it.id === cur}" data-fn="${esc(it.id)}" title="${esc(it.note || it.id)}"><span class="fnn">${esc(it.where || it.name)}</span>`
          + `<span class="fnb">${esc(it.name)}${it.block && it.block !== it.name ? ` · logic block ${esc(it.block)}` : ""}</span><span class="fns ${kind}">${label}</span></button></div>`;
      }).join("");
    }
    if (part) html += `<div class="fnvl">${esc(g.voltageLevel ? "Voltage level " + g.voltageLevel : "Not in a voltage level")}</div>` + part;
  }
  if (!shown) html = `<div class="hint">No function matches "${esc(find)}".</div>`;
  html += `<button class="fnrow fnnew${S.free ? " on" : ""}" aria-pressed="${S.free}" data-fn=""><span class="fnn">New logic, not in the SCD file</span><span class="fnb">Draw it and type the addresses. The SCD file still checks them.</span></button>`;
  const list = $("fnList"), keep = list.scrollTop; list.innerHTML = html; list.scrollTop = keep;
  // the chosen function is in view in the list, without moving the page
  const on = list.querySelector(".fnrow.on:not(.fnnew)");
  if (on && (on.offsetTop < list.scrollTop || on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = on.offsetTop - 40;
  $("fnCount").textContent = `${count} function${count !== 1 ? "s" : ""}, ${ready} ready to test`;
  fnBar(groups);
}
// ---------------------------------------------------------------- one plan for many functions
// The ticked functions that are still ready (a new logic or SCD file can change that) go into one file, one test
// case each, with the size and the test type chosen for the single plan.
const FN_SEL = new Set();
const readyIds = (groups) => (LOGIC_FILE ? groups.flatMap((g) => g.bays.flatMap((b) => b.items)).filter((it) => it.state === "ready").map((it) => it.id) : []);
function fnBar(groups = fnItems()) {
  // a tick on a function that is no longer ready (the file in the editor changed) goes
  const ready = readyIds(groups); for (const id of [...FN_SEL]) if (!ready.includes(id)) FN_SEL.delete(id);
  const n = FN_SEL.size;
  $("fnAll").checked = !!ready.length && n === ready.length; $("fnAll").indeterminate = n > 0 && n < ready.length; $("fnAll").disabled = !ready.length;
  $("fnPlan").disabled = !n;
  const shown = new Set(Array.from($("fnList").querySelectorAll("[data-sel]"), (c) => c.dataset.sel)), hidden = [...FN_SEL].filter((id) => !shown.has(id)).length;
  $("fnSelText").textContent = !LOGIC_FILE ? "To plan many functions at once, import the logic file." : !ready.length ? "No function is ready to test." : `${n} of ${ready.length} ready function${ready.length !== 1 ? "s" : ""} ticked` + (hidden ? `, ${hidden} of them hidden by the search` : "");
}
function planMany() {
  const ids = readyIds(fnItems()).filter((id) => FN_SEL.has(id));
  const r = call(() => Model.generateMany(S.scd, Model.readDocument(S.scd), LOGIC_FILE.doc, LOGIC_FILE.name, ids,
    { method: S.smart ? "smart reduction" : "every combination", testType: S.type === 2 ? "switchgear" : "single point", name: $("fnPlanName").value, windows: /Win/.test(navigator.platform) }));
  if (!r.ok) return say(r.problem || r.error, "bad");
  const g = r.ok, a = document.createElement("a");
  const url = URL.createObjectURL(new Blob([g.text], { type: "application/json" }));
  a.href = url; a.download = g.fileName; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  const left = g.skipped.length ? ` Left out: ${g.skipped.map((x) => `${x.name} (${x.why})`).join("; ")}` : "";
  say(`${g.fileName}: ${g.made.length} test case${g.made.length !== 1 ? "s" : ""}, ${g.steps} steps, ${S.smart ? "smart reduction" : "every combination"}. The download has started.${g.problems.length ? " Format problems: " + g.problems.join(", ") + "." : ""}${left}${g.notes.length ? " " + g.notes.join(" ") : ""}`, g.problems.length || left || g.notes.length ? "bad" : "ok");
}
// a fresh start for another function: no gates, no addresses
function freshLogic() {
  if (S.logic) dropLogicLink();
  setTyped(false); $("formula").value = "";
  E.gates = {}; E.wires = []; E.out = null; E.sel = null; E.seq = 0; E.valid = false;
  S.addr = S.addr.map(() => ""); S.src.in = S.src.in.map(() => "manual"); S.out = ""; S.src.out = "manual"; S.more = []; S.src.more = [];
  S.bind = null; S.bdPick = null; S.plan = null; S.origin = "drawn"; S.logicFile = null; status("plcSt", ""); S.cmdOff = false;
}
// Choosing a function keeps the work in hand when it fits that function: the logic of the logic file, the drawing or
// the typed formula is only bound to the function's signals. A logic block that fits the function better is read.
// Only work that does not fit is replaced, and drawn or typed work only on a second click, so nothing is lost unseen.
// A second click counts only for the same function and the same work: any edit, file or input count in between asks again.
let FN_CONFIRM = null, FN_FROM = null;   // FN_FROM: the block a kept logic came from, while it is unchanged
const workPrint = () => JSON.stringify([E.typed, $("formula").value, E.gates, E.wires, S.n, S.logicFile, S.logic && S.logic.program, S.addr, S.out]);
function pickFunction(id) {
  const again = !!FN_CONFIRM && FN_CONFIRM.id === id && FN_CONFIRM.work === workPrint() && FN_CONFIRM.scd === S.scd; FN_CONFIRM = null;
  const confirm = (fid) => { FN_CONFIRM = { id: fid, work: workPrint(), scd: S.scd }; };
  if (!id) {
    // the work in hand stays, now unbound: its addresses are the user's to change; only an empty page starts fresh
    const kept = S.logic || (E.typed ? !!$("formula").value.trim() : !!(Object.keys(E.gates).length || E.wires.length));
    const from = S.logic && LOGIC_FILE && S.logicFile === LOGIC_FILE.name ? S.logic.program : null;
    if (kept) { dropLogicLink(); S.origin = "drawn"; S.logicFile = null; S.bind = null; S.bdPick = null; S.plan = null; } else freshLogic();
    S.free = true; applyScl(); blockList(); draw(); checkSignals(); fit();
    FN_FROM = from ? { program: from, work: workPrint(), file: LOGIC_FILE } : null;
    return say(kept ? "New logic, not in the SCD file. Your logic and its addresses stay, no longer bound to a function: change them as you need." : "New logic, not in the SCD file. Draw the gates and type the address in each signal tile.", "ok");
  }
  const it = fnItems().flatMap((g) => g.bays.flatMap((b) => b.items)).find((x) => x.id === id);
  if (!it) return;
  const all = behaviorsOf(S.scd), b = all.find((x) => x.id === id);
  const drawn = E.typed ? !!$("formula").value.trim() : !!(Object.keys(E.gates).length || E.wires.length);
  // a block of the logic file for it, other than the one in use: read it, unless that replaces work drawn or typed here
  const block = it.block && LOGIC_FILE && !(S.logic && S.logicFile === LOGIC_FILE.name && S.logic.program === it.block);
  // a logic kept from that very block and not changed since is still that block: nothing of the user's is replaced
  const same = !!FN_FROM && FN_FROM.file === LOGIC_FILE && FN_FROM.program === it.block && FN_FROM.work === workPrint();
  if (block && (S.logic || !drawn || again || same)) { useBlock(it.block, id); draw(); checkSignals(); return; }
  const logic = S.logic && { program: S.logic.program, inputs: S.logic.inputs.map((name) => ({ name })), output: { name: S.logic.output }, outputs: (S.logic.outputs || [S.logic.output]).map((name) => ({ name })) };
  const fits = logic ? Engine.fittingBehaviors(all, logic).some((x) => x.id === id) : !drawn || Engine.shapedBehaviors(all, S.n).some((x) => x.id === id);
  if (fits) {
    // bound to the work in hand, as the choice in the line above does
    // another function: its own command may be suggested, as on the short screen
    if (!S.bd || S.bd.key !== id) S.cmdOff = false;
    S.free = false; S.bdPick = id; if (!S.logic) S.bind = null; applyScl(); draw(); checkSignals(); fit();
    if (block) confirm(id);
    return say(`${it.name}: its signals fill the tiles.${S.logic ? "" : drawn ? ` Your logic stays.${block ? ` Choose it again to read its logic block ${it.block} instead.` : ""}` : " Draw its gates, or import its logic file."}`, "ok");
  }
  if (drawn && !S.logic && !again) {
    confirm(id);
    return say(`${it.name} has ${b.inputs.length} input${b.inputs.length !== 1 ? "s" : ""}, and your logic has ${S.n}. Choose it again to ${block ? `read its logic block ${it.block} in place of your logic` : `clear your logic and start ${it.name}`}.`, "bad");
  }
  freshLogic(); S.free = false; S.bdPick = id; applyScl(); blockList(); draw(); checkSignals(); fit();
  say(`${it.name}: ${it.note} Its signals come from the SCD file. Draw its gates, or import its logic file.`, "ok");
}
function scdLine() {
  const el = $("scdLine"), what = E.typed ? "the formula" : "the drawing", choose = () => (S.bdChoices.length > (S.bindNeed ? 0 : 1) ? ` <select data-bd aria-label="BehaviorDescription">${(S.bd ? "" : '<option value="">Choose one</option>')
    + S.bdChoices.map((k) => `<option value="${esc(k)}"${S.bd && S.bd.key === k ? " selected" : ""}>${esc(optionText(k))}</option>`).join("")}</select>` : "");
  if (!S.hasScd) { el.hidden = true; return; }
  const name = esc(HOST.on && HOST.inUse ? "the file open in the editor" : $("scdName").textContent || "the SCD file"), describe = (b) =>
    `<b>${esc(b.name)}</b> (${esc(b.path)}: input${b.inputs.length !== 1 ? "s" : ""} ${b.inputs.map((v) => esc(v.varName)).join(", ") || "none"}; output ${b.outputs.map((v) => esc(v.varName)).join(", ") || "none"})`;
  el.hidden = false; el.className = "hint scdline";
  if (!S.scd) { el.className += " bad"; el.textContent = "The SCD file could not be read."; return; }
  if (S.free && !S.logic) { el.innerHTML = `SCD file: ${name}. New logic, not in the SCD file: draw it and type the address in each tile. The SCD file still checks every address.`; return; }
  if (S.bd) { el.innerHTML = `SCD file: ${name}. Signals from the BehaviorDescription <b>${esc(S.bd.name)}</b> (${esc(S.bd.path)}): `
    + `${S.bd.ins.map((v, i) => `Input${i + 1} is ${esc(v)}`).join(", ")}, ${(S.bd.outs || [S.bd.out]).map((v, k) => `Output${k + 1} is ${esc(v)}`).join(", ")}.${choose()}`
    + (S.logic || E.typed || Object.keys(E.gates).length ? "" : " Import its logic file to draw the gates, or draw them."); return; }
  if (S.bindNeed) { el.innerHTML = `SCD file: ${name}. ${waitText(what)}` + (S.bdChoices.length ? ` Or use one that fits ${what}:${choose()}` : ""); return; }
  // several fit: the function list below names them all, with their bays
  if (S.bdChoices.length > 1) { el.innerHTML = `SCD file: ${name}. ${S.bdChoices.length} functions fit ${S.logic ? "this logic" : what}. Choose the one to test in the list below.`; return; }
  const all = behaviorsOf(S.scd);
  if (S.logic) { el.innerHTML = `SCD file: ${name}.` + (S.logic.format === "IEC 61131-10" ? " It has no BehaviorDescription that fits this logic, so type the addresses in the tiles." : ""); return; }
  el.innerHTML = `SCD file: ${name}. ` + (!all.length ? "It has no BehaviorDescription. Draw the logic and type the addresses, or import the logic file."
    : all.length === 1 ? `It describes ${describe(all[0])}. Import its logic file to draw the gates and take these signals.`
    : `It describes ${all.length} BehaviorDescriptions: ${all.slice(0, 3).map(describe).join("; ")}${all.length > 3 ? `; and ${all.length - 3} more` : ""}. Import the logic file to draw the gates and take its signals.`);
}

// Inside an editor. The OpenSCD plugin shows this page in a frame and sends the SCL file that is open in the
// editor, as text, each time that file changes. The page uses it as its SCD file, so there is nothing to browse
// for. The user can still choose another file with Browse; one button then goes back to the editor's file.
// The example brings only its logic and signals.
// The page only ever gets a copy of the text: it cannot change the file in the editor.
const HOST = { on: new URLSearchParams(location.search).has("embed") && window.parent !== window, text: null, name: "", inUse: true, error: false, got: false };
function hostNote() {
  if (!HOST.on) return;
  $("hostNote").hidden = false;
  $("hostUse").hidden = HOST.inUse || HOST.text === null;
  $("hostText").textContent = !HOST.inUse ? "This is not the file open in the editor."
    : HOST.error ? "The file open in the editor could not be read. Choose Browse to load an SCD file."
    : HOST.text === null ? "No file is open in the editor. Open the SCL file there, or choose Browse."
    : "This is the file open in the editor. It follows every change you make there.";
}
function useHostFile() {
  const had = !!S.plan;
  HOST.inUse = true; S.plan = null;
  if (HOST.text === null) { S.scd = null; S.hasScd = false; $("scdName").textContent = ""; }
  else { const r = call(() => Engine.parse(HOST.text)); S.scd = r.ok || null; S.hasScd = true; $("scdName").textContent = (HOST.name || "SCL file") + " (open in the editor)"; }
  hostNote(); applyScl();
  if (S.step === 0) draw();
  if (S.step === 1) checkSignals();
  $("res").hidden = true;
  if (S.step === 2 && had) say("The file in the editor changed. Generate the plan again.");
}
// Some editors take a plugin out of the page when the user looks at another tab, and put a new one in later.
// The frame then loads this page again. So inside an editor the page keeps the work of the Logic test in the
// session storage of the browser (the logic, the addresses, the choices), and takes it up again when it starts.
// The work stays in the browser, for this browser tab only. The SCD file is not kept: the editor sends it again.
const KEEP = "stt-embed-work";
function keepWork() {
  try {
    sessionStorage.setItem(KEEP, JSON.stringify({ v: 1,
      S: { smart: S.smart, n: S.n, addr: S.addr, out: S.out, more: S.more, cmd: S.cmd, type: S.type, step: S.step, src: S.src, origin: S.origin, logicFile: S.logicFile, logic: S.logic, bdPick: S.bdPick, bind: S.bind, free: S.free, cmdOff: S.cmdOff },
      E: { gates: E.gates, wires: E.wires, out: E.out, seq: E.seq, typed: E.typed, valid: E.valid, v: E.v, fitted: E.fitted },
      formula: $("formula").value, name: $("name").value, plc: $("plcSt").textContent }));
  } catch (e) { /* no session storage: the work is not kept */ }
}
// The kept work as a checked copy, or null. Nothing from the storage reaches the page unchecked: a record
// that an older or newer build wrote, or a damaged one, is left alone, and the page starts empty.
function checkedWork(w) {
  const str = (x) => typeof x === "string", num = (x) => typeof x === "number" && Number.isFinite(x), src = (x) => x === "manual" || x === "codesys" || x === "scl";
  if (!w || w.v !== 1 || !w.S || !w.E) return null;
  const s = w.S, e = w.E, n = s.n;
  if (!Number.isInteger(n) || n < 1 || n > 10) return null;
  if (!Array.isArray(s.addr) || s.addr.length !== n || !s.addr.every(str) || !str(s.out) || !str(s.cmd)) return null;
  if (!s.src || !Array.isArray(s.src.in) || s.src.in.length !== n || !s.src.in.every(src) || !src(s.src.out) || !src(s.src.cmd)) return null;
  // further outputs: kept work from before they existed has none
  const more = s.more === undefined ? [] : s.more, moreSrc = s.src.more === undefined ? [] : s.src.more;
  if (!Array.isArray(more) || more.length > 9 || !more.every(str) || !Array.isArray(moreSrc) || moreSrc.length !== more.length || !moreSrc.every(src)) return null;
  if ((s.type !== 1 && s.type !== 2) || ![0, 1, 2].includes(s.step) || typeof s.smart !== "boolean") return null;
  if (!["drawn", "plcopen file", "scl file reference"].includes(s.origin) || !(s.logicFile === null || str(s.logicFile))) return null;
  const lg = s.logic;
  if (lg && lg.outputs !== undefined && !(Array.isArray(lg.outputs) && lg.outputs.length >= 1 && lg.outputs.every(str))) return null;
  if (!(lg === null || lg === undefined || (lg && str(lg.program) && str(lg.output) && str(lg.format) && Array.isArray(lg.inputs) && lg.inputs.length === n && lg.inputs.every(str)))) return null;
  if (!e.gates || typeof e.gates !== "object" || Array.isArray(e.gates) || !Array.isArray(e.wires)) return null;
  const gates = {};
  for (const [id, g] of Object.entries(e.gates)) {
    if (!/^g\d+$/.test(id) || !g || !(g.type in GATES) || !num(g.x) || !num(g.y) || !num(g.w) || !str(g.name) || !/^[A-Z]+\d+$/.test(g.name)) return null;
    gates[id] = { type: g.type, x: g.x, y: g.y, name: g.name, w: g.w };
  }
  const end = (id, to) => str(id) && (id in gates || (to ? id === "out" : /^in\d+$/.test(id) && +id.slice(2) < n));
  if (!e.wires.every((x) => x && end(x.from, false) && end(x.to, true))) return null;
  if (!(e.out === null || (e.out && num(e.out.x) && num(e.out.y)))) return null;
  if (!e.v || !num(e.v.x) || !num(e.v.y) || !num(e.v.k) || e.v.k < 0.05 || e.v.k > 20 || !Number.isInteger(e.seq) || e.seq < 0) return null;
  return {
    S: { smart: s.smart, n, addr: s.addr.slice(), out: s.out, more: more.slice(), cmd: s.cmd, type: s.type, step: s.step, src: { in: s.src.in.slice(), out: s.src.out, cmd: s.src.cmd, more: moreSrc.slice() }, origin: s.origin, logicFile: s.logicFile,
      logic: lg ? { program: lg.program, inputs: lg.inputs.slice(), output: lg.output, outputs: Array.isArray(lg.outputs) ? lg.outputs.slice() : [lg.output], format: lg.format } : null, bdPick: str(s.bdPick) ? s.bdPick : null,
      bind: s.bind && str(s.bind.key) && str(s.bind.out) && Array.isArray(s.bind.ins) && s.bind.ins.length === n && s.bind.ins.every(str)
        && (s.bind.outs === undefined || (Array.isArray(s.bind.outs) && s.bind.outs.length >= 1 && s.bind.outs.every(str)))
        ? { key: s.bind.key, ins: s.bind.ins.slice(), out: s.bind.out, ...(s.bind.outs ? { outs: s.bind.outs.slice() } : {}) } : null,
      free: s.free === true, cmdOff: s.cmdOff === true },
    E: { gates, wires: e.wires.map((x) => ({ from: x.from, to: x.to })), out: e.out ? { x: e.out.x, y: e.out.y } : null, seq: e.seq, typed: e.typed === true, valid: e.valid === true, v: { x: e.v.x, y: e.v.y, k: e.v.k }, fitted: e.fitted === true },
    formula: str(w.formula) ? w.formula : "", name: str(w.name) ? w.name : "", plc: str(w.plc) ? w.plc : "",
  };
}
/** Takes up the kept work. Returns the step the user was at, or 0. */
function restoreWork() {
  let w = null;
  try { w = checkedWork(JSON.parse(sessionStorage.getItem(KEEP) || "null")); } catch (e) { w = null; }
  if (!w) { try { sessionStorage.removeItem(KEEP); } catch (e) { /* nothing kept */ } return 0; }
  Object.assign(S, w.S, { plan: null }); Object.assign(E, w.E, { sel: null, drag: null });
  $("nSel").value = S.n; setTyped(E.typed); $("formula").value = w.formula; if (w.name) $("name").value = w.name;
  if (w.plc) status("plcSt", w.plc, w.plc.startsWith("✕"));
  document.querySelectorAll("#seg button").forEach((b) => b.classList.toggle("a", +b.dataset.t === S.type));
  return S.step;
}
// Starts the page inside an editor with the kept work. If the work cannot be drawn after all, it is dropped
// and the page starts empty, so a bad record never stops the page.
function startInEditor() {
  const fresh = { S: JSON.parse(JSON.stringify({ smart: S.smart, n: S.n, addr: S.addr, out: S.out, more: S.more, cmd: S.cmd, type: S.type, step: 0, src: S.src, origin: S.origin, logicFile: S.logicFile, logic: null, bdPick: null, bind: null, free: false })),
    E: JSON.parse(JSON.stringify({ gates: E.gates, wires: E.wires, out: E.out, seq: E.seq, typed: E.typed, valid: E.valid, v: E.v, fitted: E.fitted })) };
  try { show(restoreWork()); }
  catch (e) {
    try { sessionStorage.removeItem(KEEP); } catch (x) { /* nothing kept */ }
    Object.assign(S, fresh.S, { plan: null }); Object.assign(E, fresh.E, { sel: null, drag: null });
    $("nSel").value = S.n; setTyped(false); $("formula").value = "";
    show(0);
  }
}
if (HOST.on) {
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(keepWork, 250); };
  for (const type of ["pointerup", "click", "keyup", "change", "input", "wheel"]) document.addEventListener(type, later, true);
  window.addEventListener("pagehide", keepWork);
  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== window.parent || !d || d.type !== "stt-doc") return;
    const text = typeof d.text === "string" ? d.text : null, first = !HOST.got, same = text === HOST.text;
    HOST.got = true; HOST.text = text; HOST.name = typeof d.name === "string" ? d.name : ""; HOST.error = text === null && d.error === true;
    if (!HOST.inUse) return hostNote();
    // the same content again (only the name of the file changed): the plan and the check stay as they are
    if (same && !first) { if (text !== null) $("scdName").textContent = (HOST.name || "SCL file") + " (open in the editor)"; return hostNote(); }
    useHostFile();
  });
}
// ---------------------------------------------------------------- the BehaviorDescription of the SCD file
// A logic file from a function modelling tool (S.E.T., for example) carries no IEC 61850 address. The SCD file
// does: its BehaviorDescription binds each variable of the logic to the data of a logical node. Each address
// read there gets the source "scl". An address the user typed, or one from a CODESYS file, is never replaced:
// when the SCD file says something else, the check of the signals shows both and the user chooses.
// The logic is no longer the file's (it was drawn or typed): the link to its BehaviorDescription ends.
// The addresses stay as they are.
function dropLogicLink() {
  // the addresses stay, and they are the user's now
  S.src.in = S.src.in.map((s) => (s === "scl" ? "manual" : s)); if (S.src.out === "scl") S.src.out = "manual";
  S.src.more = S.src.more.map((s) => (s === "scl" ? "manual" : s));
  S.logic = null; S.bd = null; S.alt = { in: [], out: "", more: [] }; S.note = { in: [], out: "", more: [] }; S.spec = { in: [], out: "", more: [] }; S.bdChoices = []; }
function applyScl() { applyScl0(); suggestCmd(); scdLine(); fnList(); }
// The command of a switchgear test is not in a BehaviorDescription. When Output1 is an interlocking node (CILO),
// the SCD file suggests the CSWI of the same switch. Only an empty command, or one suggested before, is filled.
const CMD_NODES = new WeakMap();
// the Send1 tile shows the command without drawing the diagram again, so the field being typed in keeps its focus
function showCmd() {
  const i = document.querySelector('#draw [data-sig="cmd"]'), r = document.querySelector('#draw [data-role="cmd"]');
  if (i && document.activeElement !== i) i.value = S.type === 2 ? S.cmd : "";
  if (r) r.textContent = cmdRole();
}
function suggestCmd() {
  // with no readable SCD file a suggestion has nothing behind it
  if (!S.scd) { if (S.src.cmd === "scl") { S.cmd = ""; S.src.cmd = "manual"; } return; }
  if (S.type !== 2 || !(S.src.cmd === "scl" || (!S.cmd.trim() && !S.cmdOff))) return;
  if (!CMD_NODES.has(S.scd)) CMD_NODES.set(S.scd, call(() => Engine.commandNodes(S.scd)).ok || new Map());
  const c = Engine.suggestCommand(CMD_NODES.get(S.scd), S.out);
  S.cmd = c || ""; S.src.cmd = c ? "scl" : "manual";
}
function applyScl0() {
  const before = S.bd;
  S.bd = null; S.alt = { in: [], out: "", more: [] }; S.note = { in: [], out: "", more: [] }; S.spec = { in: [], out: "", more: [] }; S.bdChoices = [];
  if (S.origin === "scl file reference") S.origin = "plcopen file";
  const logic = S.logic && { program: S.logic.program, inputs: S.logic.inputs.map((name) => ({ name })), output: { name: S.logic.output },
    outputs: (S.logic.outputs || [S.logic.output]).map((name) => ({ name })) };
  const fit = logic && S.scd && S.logic.inputs.length === S.n ? call(() => { const all = Engine.readBehaviors(S.scd), fits = Engine.fittingBehaviors(all, logic);
    return { fits, m: Engine.matchBehavior(all, logic, S.bdPick) }; }) : {};
  let fits = fit.ok ? fit.ok.fits : [], m = fit.ok ? fit.ok.m : null;
  S.bindNeed = 0;
  if (S.logic) S.bind = m ? Engine.bindingOf(m) : null;
  // No logic file: the SCD file still says which signals the function uses.
  else if (S.scd && !S.free) {
    const all = behaviorsOf(S.scd);
    // Already bound (a logic file was edited, or a BehaviorDescription was taken before): the variable names decide,
    // so Input1 keeps its variable whatever the order in the SCD file. A different number of inputs waits.
    if (S.bind) { const r = Engine.rebindBehavior(all, S.bind, S.n); if (r.gone) { S.bind = null; S.bdPick = null; } else { m = r.m; S.bindNeed = r.need; fits = Engine.shapedBehaviors(all, S.n); } }
    // First binding: a BehaviorDescription with one output and as many inputs as the drawing, input by input in the
    // order of the SCD file. Before any gate is drawn, the number of inputs follows the BehaviorDescription, once.
    if (!S.bind) {
      const blank = !E.typed && !Object.keys(E.gates).length && !E.wires.length;
      fits = Engine.shapedBehaviors(all, blank ? 0 : S.n); m = Engine.bindBehavior(all, blank ? 0 : S.n, S.bdPick);
      if (m) {
        S.bind = Engine.bindingOf(m);
        if (m.inputs.length !== S.n) {
          S.n = m.inputs.length; $("nSel").value = S.n;
          S.addr = Array.from({ length: S.n }, (_, i) => S.addr[i] || ""); S.src.in = Array.from({ length: S.n }, (_, i) => S.src.in[i] || "manual");
        }
      }
    }
  }
  // while a binding waits for its number of inputs, the ones that fit the drawing now are offered, even a single one
  if (fits.length > 1 || (S.bindNeed && fits.length)) S.bdChoices = fits.map((b) => b.id);
  if (!m) {
    // addresses that came from a BehaviorDescription no longer have one behind them
    // and once the logic is no longer the file's, an address that came from an earlier SCD file is the user's now
    if (!S.logic && S.scd) { S.src.in = S.src.in.map((s) => (s === "scl" ? "manual" : s)); if (S.src.out === "scl") S.src.out = "manual"; S.src.more = S.src.more.map((s) => (s === "scl" ? "manual" : s)); }
    if (S.logic && (before || S.scd)) { S.addr = S.addr.map((a, i) => (S.src.in[i] === "scl" ? "" : a)); S.src.in = S.src.in.map((s) => (s === "scl" ? "manual" : s)); if (S.src.out === "scl") { S.out = ""; S.src.out = "manual"; }
      S.more = S.more.map((a, k) => (S.src.more[k] === "scl" ? "" : a)); S.src.more = S.src.more.map((s) => (s === "scl" ? "manual" : s)); }
    // a further output with no address and nothing that asks for it (no logic file with several outputs) goes
    if (!(S.logic && S.logic.outputs && S.logic.outputs.length > 1)) {
      const keep = S.more.map((a) => !!a.trim()); S.more = S.more.filter((_, k) => keep[k]); S.src.more = S.src.more.filter((_, k) => keep[k]);
    }
    return;
  }
  S.bd = { name: m.behavior.name, path: m.behavior.path, key: m.behavior.id, ins: m.inputs.map((v) => v.varName), out: m.output.varName, outs: (m.outputs || [m.output]).map((v) => v.varName) };
  if (S.origin === "plcopen file") S.origin = "scl file reference";
  const take = (cur, src, v) => {
    if (!cur.trim() || src === "scl" || (v.address && cur.trim() === v.address)) return { address: v.address, src: v.address ? "scl" : "manual", alt: "" };
    return { address: cur, src, alt: v.address && v.address !== cur.trim() ? v.address : "" };
  };
  m.inputs.forEach((v, i) => { const t = take(S.addr[i] || "", S.src.in[i], v); S.addr[i] = t.address; S.src.in[i] = t.src; S.alt.in[i] = t.alt; S.note.in[i] = v.problem; S.spec.in[i] = v.specified && v.dataName ? v.dataName : ""; });
  const t = take(S.out, S.src.out, m.output); S.out = t.address; S.src.out = t.src; S.alt.out = t.alt; S.note.out = m.output.problem; S.spec.out = m.output.specified && m.output.dataName ? m.output.dataName : "";
  // the further outputs: as many as the binding has, each taken like Output1
  const more = (m.outputs || [m.output]).slice(1);
  S.more = more.map((v, k) => { const tk = take(S.more[k] || "", S.src.more[k] || "manual", v); S.src.more[k] = tk.src; S.alt.more[k] = tk.alt; S.note.more[k] = v.problem; S.spec.more[k] = v.specified && v.dataName ? v.dataName : ""; return tk.address; });
  S.src.more.length = S.more.length;
  S.plan = null;
}
function useScl(sig) {
  if (sig === "out") { S.out = S.alt.out; S.src.out = "scl"; S.alt.out = ""; }
  else if (isMore(sig)) { const k = moreAt(sig); S.more[k] = S.alt.more[k]; S.src.more[k] = "scl"; S.alt.more[k] = ""; }
  else { const i = +sig.slice(2); S.addr[i] = S.alt.in[i]; S.src.in[i] = "scl"; S.alt.in[i] = ""; }
  S.plan = null; draw(); checkSignals();
}

function checkSignals() {
  suggestCmd();
  const g = signals(), list = g.inputs.map((a, i) => ["Input" + (i + 1), a]).concat([["Output1", g.assess]], g.more.map((a, k) => ["Output" + (k + 2), a]), g.command ? [["Send1", g.command]] : []);
  S.scdOk = false; S.parent = null;
  const r = S.hasScd && !S.scd ? {} : call(() => Engine.checkSignals(S.scd, list));
  if (!r.ok) { status("scdSt", "✕ not readable", true); $("chk").innerHTML = ""; $("chkCnt").textContent = ""; $("chkText").textContent = ""; say("This file is not a readable SCD file."); return false; }
  if (S.hasScd) S.parent = Engine.findDevice(Engine.readScd(S.scd).ieds, g.assess);
  const bad = r.ok.filter((x) => !x.ok).length, col = (n) => (/^Output\d+$/.test(n) ? "#10B981" : n === "Send1" ? css("--cmd") : css("--in"));
  const sigOf = (n) => (n === "Output1" ? "out" : n === "Send1" ? "cmd" : /^Output\d+$/.test(n) ? "o" + n.slice(6) : "in" + (+n.slice(5) - 1));
  const noteOf = (sig) => (sig === "out" ? S.note.out : isMore(sig) ? S.note.more[moreAt(sig)] : sig.startsWith("in") ? S.note.in[+sig.slice(2)] : "") || "";
  const altOf = (sig) => (sig === "out" ? S.alt.out : isMore(sig) ? S.alt.more[moreAt(sig)] : sig.startsWith("in") ? S.alt.in[+sig.slice(2)] : "") || "";
  const choose = S.bdChoices.length > (S.bindNeed ? 0 : 1) ? ` <select data-bd aria-label="BehaviorDescription">${(S.bd ? "" : '<option value="">Choose one</option>') + S.bdChoices.map((k) => `<option value="${esc(k)}"${S.bd && S.bd.key === k ? " selected" : ""}>${esc(optionText(k))}</option>`).join("")}</select>` : "";
  const head = S.bd ? `<div class="ck src">Signals from the BehaviorDescription <b>${esc(S.bd.name)}</b> of the SCD file (${esc(S.bd.path)}).${choose}</div>`
    : S.bindNeed ? `<div class="ck src">${waitText(E.typed ? "the formula" : "the drawing")}${S.bdChoices.length ? ` Or use one that fits ${E.typed ? "the formula" : "the drawing"}:${choose}` : ""}</div>`
    : S.bdChoices.length > 1 ? `<div class="ck src">${S.bdChoices.length} BehaviorDescriptions of the SCD file fit ${S.logic ? "this logic" : E.typed ? "the formula" : "the drawing"}. Choose the one to test:${choose}</div>`
    // a logic from a function modelling tool, but the SCD file says nothing about it: say so, so nobody wonders why the addresses stay empty
    : S.hasScd && S.scd && S.logic && S.logic.format === "IEC 61131-10" ? `<div class="ck src">This SCD file has no BehaviorDescription that fits ${S.logic.program ? `the logic <b>${esc(S.logic.program)}</b>` : "this logic"}, so it gives no addresses. Load the SCD file saved from the same project in the function modelling tool, or type the addresses.</div>` : "";
  $("chk").innerHTML = head + r.ok.map((x) => { const sig = sigOf(x.name), why = !x.address && noteOf(sig) ? noteOf(sig) : x.problem, alt = altOf(sig);
    return `<div class="ck${x.ok ? "" : " bad"}"><span class="e" style="background:${col(x.name)}"></span><b>${x.name}</b><span class="a">${esc(x.address) || (specOf(sig) ? `<span class="spec">${esc(specOf(sig))}</span>` : "(empty)")}</span>
<span class="r">${x.ok ? (S.hasScd ? "✓ found" : "✓ form correct") : "✕ problem"}</span><span class="m">${esc(why || (sig === "cmd" && S.src.cmd === "scl" ? "Suggested: the control node (CSWI) of the switch whose interlocking gives Output1. Change it in the Send1 tile if needed." : ""))}</span>${x.ok ? "" : `<button class="btn sm" data-go="${sig}">Go to the signal</button>`}</div>`
      + (alt ? `<div class="ck alt"><span class="m">The SCD file gives ${esc(alt)} for ${x.name}.</span><button class="btn sm" data-alt="${sig}">Use the SCD file's address</button></div>` : ""); }).join("");
  $("chkCnt").textContent = bad ? `${bad} problem${bad !== 1 ? "s" : ""}` : (S.hasScd ? "No problems" : "");
  $("chkCnt").className = "cnt" + (bad ? " bad" : "");
  $("chkText").textContent = !S.hasScd ? (HOST.on ? "Load the SCD file." : "Load the SCD file on the first step, with Import SCD file.") + " Until then, only the form of the addresses is checked."
    : bad ? `${r.ok.length - bad} of ${r.ok.length} signals are correct. Correct the problems before you generate the plan.` : `All ${r.ok.length} signals are in the SCD file.`;
  $("dut").textContent = !S.hasScd ? "Shown after you load the SCD file" : S.parent ? `✓ ${S.parent}, found from the Output1 address` : "✕ No device in the SCD file matches the Output1 address";
  status("scdSt", S.hasScd ? "✓ file read" : "");
  S.scdOk = S.hasScd && !bad && !!S.parent;
  if (S.step === 1) say();
  return S.scdOk;
}
function nextScd() {
  if (!S.hasScd) return say(HOST.on ? "Load the SCD file first." : "Load the SCD file first: go back and choose Import SCD file.");
  if (!checkSignals()) return say(S.parent ? "Correct the problems in the list first." : "No device in the SCD file matches the Output1 address.");
  show(2);
}

// ---------------------------------------------------------------- 3 generate
function generate() {
  if (!logicOk()) { const m = $("m2").textContent; show(0); return say(m); }
  if (!checkSignals()) { show(1); return say(S.hasScd ? "Correct the problems in the list first." : HOST.on ? "Load the SCD file first." : "Load the SCD file first: go back and choose Import SCD file."); }
  const name = $("name").value.trim();
  if (!name || /[\\/:*?"<>|]/.test(name)) return say('Give the test plan a name without these characters: \\ / : * ? " < > |');
  const g = signals();
  // the neutral test plan first, then the file for the test set
  const r = call(() => Engine.exportStationScout(Engine.makeTestPlan({ name, formula: $("formula").value, signals: planSignals(),
    testType: S.type, method: S.smart, origin: S.origin, reference: S.logicFile }, S.scd)));
  if (!r.ok) return say(r.problem || ("The test plan could not be made: " + r.error));
  const { text, steps, problems } = r.ok, valid = problems.length === 0;
  // on Windows, write Windows line ends, as the earlier Windows tool did
  S.plan = { name: name + ".json", text: /Win/.test(navigator.platform) ? text.replace(/\n/g, "\r\n") : text };
  $("s0").textContent = steps; $("s1").textContent = S.n; $("s2").textContent = valid ? "✓" : "✕";
  $("s2").style.color = valid ? css("--good") : css("--warn");
  $("resName").textContent = S.plan.name;
  $("log").textContent = [`Read ${g.inputs.length + 1 + g.more.filter(Boolean).length + (g.command ? 1 : 0)} signal addresses`].concat(S.bd ? [`Signals from the BehaviorDescription ${S.bd.name} of the SCD file (${S.bd.path})`] : []).concat([ `Device under test: ${S.parent}`, "All signal addresses found in the SCD file",
    S.smart ? `Smart reduction (MC/DC): ${steps - 1} combinations that show each input changes the answer, and 1 starting step` : `Built ${2 ** S.n} input combinations and 1 starting step`, `Made ${S.plan.name}` + (valid ? " and checked its format" : "")]).join("\n");
  $("res").hidden = false; say("Test plan ready. The download has started.", "ok"); download();
}
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([S.plan.text], { type: "application/json" }));
  a.download = S.plan.name; document.body.appendChild(a); a.click(); a.remove();
}
async function example() {
  const get = async (p, n) => new File([await (await fetch(p)).blob()], n);
  S.cmd = "AA1D1Q01Q1QB1/CSWI1.Pos"; S.src.cmd = "manual";
  await loadPlc(await get("examples/interlocking_FBD_61131-3.xml", "interlocking_FBD_61131-3.xml"));
  // Inside an editor the SCD file is the one the user builds there: the example brings its logic and its
  // signals only, and the check follows the file in the editor as it grows.
  if (HOST.on) {
    const none = HOST.inUse && HOST.text === null;
    keepWork();                          // the fetches above end after the saving timer of the click
    return say("Example logic and signals loaded. " + (none ? "No SCD file is in use yet." : "The SCD file stays the one in use.")
      + " To try the example SCD file, download it with the link under the diagram and open it in the editor.", "ok");
  }
  await loadScd(await get("examples/20261217_NUCBX1.scd", "20261217_NUCBX1.scd"));
  say("Example loaded: the logic, the signals and the SCD file. Choose Next.", "ok");
}

// ---------------------------------------------------------------- 3 how many steps (smart reduction, MC/DC)
function smartInfo() {
  // the steps come from the neutral test plan, so the table shows what the file will hold
  const r = call(() => Engine.buildTestPlan({ name: "", formula: $("formula").value, signals: planSignals(), testType: S.type, method: true }));
  if (!r.ok) return { error: r.problem || r.error };
  return { steps: r.ok.steps, sw: S.type === 2 };
}
function sizes() {
  $("cAll").textContent = `${2 ** S.n + 1} steps`;
  const info = smartInfo();
  $("oSmart").classList.toggle("off", !!info.error);
  $("szSmart").disabled = !!info.error;
  $("cSmart").textContent = info.error ? "not available" : `${info.steps.length} steps`;
  $("dSmart").textContent = info.error || "Every input is shown to change the answer on its own, with all other inputs held the same.";
  if (info.error && S.smart) S.smart = false;
  $("szAll").checked = !S.smart; $("szSmart").checked = S.smart;
  $("oAll").classList.toggle("on", !S.smart); $("oSmart").classList.toggle("on", S.smart);
  $("prev").hidden = !S.smart;
  if (S.smart) preview(info);
}
function preview({ steps, sw }) {
  const n = S.n, g = signals(), cmd = sw && g.command, start = steps[0], rows = steps.slice(1);
  const sent = { executed: "goes through", blocked: "blocked", none: "none" };
  const cell = (v, ring) => `<td><span class="${sw ? (v ? "po" : "pc") : v ? "pc" : "po"}${ring ? " pf" : ""}">${sw ? (v ? "open" : "closed") : String(v)}</span></td>`;
  const res = (v) => `<td class="${v ? "rg" : "rb"}">${sw ? (v ? "Released" : "Not released") : String(v)}</td>`;
  // a further output is written by the same result: it expects the same value in every step
  const same = (v) => g.more.map((a) => (a ? res(v) : "")).join("");
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const head = (label, addr) => {
    const a = (addr || "").trim(), cut = a.indexOf("/");
    const shown = !a ? "no address" : cut > 0 ? esc(a.slice(0, cut + 1)) + "<br>" + esc(a.slice(cut + 1)) : esc(a);
    return `<th title="${esc(a || "no address")}">${label}<span class="pa">${shown}</span></th>`;
  };
  let h = "<tr><th>Step</th>" + Array.from({ length: n }, (_, i) => head(`Input${i + 1}`, g.inputs[i])).join("") + head(g.more.some(Boolean) ? "Expected Output1" : "Expected", g.assess) + g.more.map((a, k) => a ? head(`Expected Output${k + 2}`, a) : "").join("") +
    (cmd ? head("Command", g.command) : "") + "<th>Versus</th></tr>";
  h += "<tr><td>1</td>" + start.inputs.map((v) => cell(v)).join("") + res(start.expected) + same(start.expected) + (cmd ? `<td>${sent[start.command]}</td>` : "") + "<td></td></tr>";
  rows.forEach((x, j) => {
    const ring = new Set(x.proves.map(([i]) => i));
    const why = x.proves.map(([, other]) => `step ${other + 1}`).join(", ");
    h += `<tr><td>${j + 2}</td>` + x.inputs.map((v, i) => cell(v, ring.has(i))).join("") + res(x.expected) + same(x.expected) +
      (cmd ? `<td>${sent[x.command]}</td>` : "") + `<td>${why}</td></tr>`;
  });
  $("pt").innerHTML = h;
}
function pick(smart) { if (smart && $("szSmart").disabled) return; if (S.smart !== smart) { S.smart = smart; S.plan = null; $("res").hidden = true; } sizes(); }
$("oAll").onclick = (e) => { e.preventDefault(); pick(false); };
$("oSmart").onclick = (e) => { e.preventDefault(); pick(true); };

// ---------------------------------------------------------------- what's new
function whatsNew(open) { $("wn").hidden = !open; if (open) $("wnX").focus(); }
$("wnBtn").onclick = (e) => { e.preventDefault(); whatsNew(true); };
$("wnX").onclick = () => whatsNew(false);
$("wn").onclick = (e) => { if (e.target === $("wn")) whatsNew(false); };
$("wnGo").onclick = (e) => { e.preventDefault(); whatsNew(false); show(2); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("wn").hidden) whatsNew(false); });

// ---------------------------------------------------------------- wiring
$("nSel").innerHTML = Array.from({ length: 10 }, (_, i) => `<option${i === 1 ? " selected" : ""}>${i + 1}</option>`).join("");
$("plcFile").onchange = (e) => e.target.files[0] && loadPlc(e.target.files[0]);
$("scdFile").onchange = (e) => e.target.files[0] && loadScd(e.target.files[0]);
$("blockSel").onchange = (e) => { if (LOGIC_FILE && e.target.value) useBlock(e.target.value); };
$("scdFile0").onchange = (e) => e.target.files[0] && loadScd(e.target.files[0]);
{ const b = $("hostUse"); if (b) b.onclick = useHostFile; }      // a page saved before this button existed has none
$("manual").onclick = () => { setTyped(!E.typed); if (E.typed) { S.origin = "drawn"; S.logicFile = null; dropLogicLink(); applyScl(); blockList(); if (!$("formula").value) $("formula").value = Array.from({ length: S.n }, (_, i) => "Input" + (i + 1)).join(" or "); draw(); } else changed(); say(); };
$("formula").oninput = () => { S.plan = null; };
$("nSel").onchange = (e) => setN(+e.target.value);
$("n0").onclick = () => { if (logicOk()) show(1); }; $("n1").onclick = nextScd; $("gen").onclick = generate;
$("b1").onclick = () => show(0); $("b2").onclick = () => show(1);
$("dl").onclick = download; $("ex").onclick = example;
$("nav").onclick = (e) => { const s = e.target.closest(".step"); if (s) show(+s.dataset.k); };
$("fnList").onclick = (e) => { const b = e.target.closest("[data-fn]"); if (b) pickFunction(b.dataset.fn); };
$("fnList").onchange = (e) => { const c = e.target.closest("[data-sel]"); if (!c) return; if (c.checked) FN_SEL.add(c.dataset.sel); else FN_SEL.delete(c.dataset.sel); fnBar(); };
// "Tick every ready function" ticks the ready functions the list shows: a search hides the others, and they stay as they are
$("fnAll").onchange = (e) => { $("fnList").querySelectorAll("[data-sel]:not(:disabled)").forEach((c) => (e.target.checked ? FN_SEL.add(c.dataset.sel) : FN_SEL.delete(c.dataset.sel))); fnList(); };
$("fnPlan").onclick = planMany;
let FN_TIMER = 0;
$("fnFind").oninput = () => { clearTimeout(FN_TIMER); FN_TIMER = setTimeout(fnList, 120); };
$("scdLine").onchange = (e) => { if (e.target.dataset.bd !== undefined && e.target.value) { S.bdPick = e.target.value; S.free = false; if (!S.logic) S.bind = null; applyScl(); draw(); checkSignals(); } };
$("chk").onchange = (e) => { if (e.target.dataset.bd !== undefined && e.target.value) { S.bdPick = e.target.value; if (!S.logic) S.bind = null; applyScl(); draw(); checkSignals(); } };
$("chk").onclick = (e) => { if (e.target.dataset.go) goSignal(e.target.dataset.go); else if (e.target.dataset.alt) useScl(e.target.dataset.alt); };
document.querySelectorAll("#seg button").forEach((b) => (b.onclick = () => setType(+b.dataset.t)));
$("mode").onchange = (e) => setMode(e.target.checked);
let saved = "dark"; try { saved = localStorage.getItem("itg-mode") || "dark"; } catch (e) { /* default */ }
$("mode").checked = saved !== "light"; wireEditor(); if (HOST.on) startInEditor(); else show(0); setMode(saved !== "light");
window.draw = draw;            // the Signal test page redraws the diagram when its tab is left
// The Logic test has started. index.html, app.js and engine.js look for this mark and show a message without it.
window.logicTestStarted = true;
// the plugin waits for this before it sends the file of the editor
if (HOST.on) { document.documentElement.dataset.embed = "1"; hostNote(); window.parent.postMessage({ type: "stt-ready" }, "*"); }
{ const n = document.getElementById("staleNote"); if (n) n.remove(); }
