"use strict";
// Interlocking Test Generator, web version. The logic is the same engine.py as the Windows program,
// run in the browser by Pyodide. No file leaves the computer.
const $ = (id) => document.getElementById(id);
const STEPS = ["Logic", "Signals", "Substation file", "Generate"];
const S = { py: null, n: 2, rows: [], addr: ["", ""], orig: [], outAddr: "", outOrig: "", type: 2, step: 0, scdOk: false, hasScd: false, plan: null };

// ---------------------------------------------------------------- frame
function show(i) {
  S.step = i;
  for (let k = 0; k < 4; k++) $("p" + k).hidden = k !== i;
  $("nav").innerHTML = STEPS.map((name, k) =>
    `<div class="step ${k === i ? "on" : k < i ? "done" : ""}"><span class="n">${k < i ? "✓" : k + 1}</span>${name}</div>`).join("");
  say();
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

// ---------------------------------------------------------------- Python
async function start() {
  S.py = await loadPyodide({ indexURL: "pyodide/" });
  for (const f of ["engine.py", "core.py"]) {
    S.py.FS.writeFile("/home/pyodide/" + f, await (await fetch("py/" + f)).text());
  }
  S.py.runPython("import json, core");
  $("loading").hidden = true;
  $("loading").style.display = "none";
}
function call(expr, args) {
  S.py.globals.set("args", S.py.toPy(args || {}));
  return JSON.parse(S.py.runPython(`
try:
    _r = {"ok": ${expr}}
except (ValueError, core.PlanError) as e:
    _r = {"problem": str(e)}
except Exception as e:
    _r = {"error": str(e)}
json.dumps(_r)`));
}
async function putFile(file, path) {
  S.py.FS.writeFile(path, new Uint8Array(await file.arrayBuffer()));
}

// ---------------------------------------------------------------- 1 logic
// The diagram is a small editor. E holds it: gates, wires and what is selected.
const GATES = { AND: "and", OR: "or", XOR: "^", NAND: "and", NOR: "or", XNOR: "^", NOT: "" };
const NEGATED = { NAND: 1, NOR: 1, XNOR: 1, NOT: 1 };
const W = 900, PW = 112, PH = 28, BW = 86, ROWH = 36;
const E = { gates: {}, wires: [], sel: null, seq: 0, typed: false, valid: false, drag: null };
const inId = (i) => "in" + i;

async function loadPlc(file) {
  await putFile(file, "/tmp/logic.xml");
  const r = call('core.read_plc("/tmp/logic.xml")');
  if (!r.ok) { status("plcSt", "✕ not readable", true); return say(r.problem || "This file is not a PLCopen XML export."); }
  const plc = r.ok;
  if (plc.unsupported.length) {
    status("plcSt", "✕ block not supported", true);
    return say("This logic uses blocks the tool cannot test: " + plc.unsupported.join(", ") + ". It handles AND, OR and XOR.");
  }
  setTyped(false);
  S.n = plc.inputs.length; $("nSel").value = S.n;
  S.addr = plc.inputs.map((d) => d.address); S.orig = S.addr.slice(); S.outAddr = S.outOrig = plc.output.address;
  $("plcName").textContent = file.name;
  status("plcSt", `✓ ${S.n} input${S.n !== 1 ? "s" : ""}, 1 output`);
  fromGraph(plc); buildRows();
  $("formula").value = plc.formula; E.valid = true;
  say("Logic read from the file. You can change it in the diagram, then choose Validate.", "ok"); draw();
}
// turns the graph read from the file into editor gates and wires, with a first layout
function fromGraph(plc) {
  const g = plc.graph, names = plc.inputs.map((d) => d.name), idOf = {}, depth = {}, y = {};
  E.gates = {}; E.wires = []; E.sel = null; E.seq = 0;
  for (const [k, nm] of Object.entries(g.in_ids)) { idOf[k] = inId(Math.max(0, names.indexOf(nm))); y[k] = inY(Math.max(0, names.indexOf(nm))); }
  const dep = (k) => (k in g.in_ids) ? 0 : (depth[k] ??= 1 + Math.max(0, ...g.block_inputs[k].map(([r]) => dep(r))));
  Object.keys(g.blocks).forEach(dep);
  const maxd = Math.max(0, ...Object.values(depth)), colw = Math.max(130, Math.min(190, (W - 20 - PW - 150 - 80) / Math.max(maxd, 1)));
  const mean = (b) => g.block_inputs[b].reduce((a, [r]) => a + y[r], 0) / Math.max(g.block_inputs[b].length, 1);
  for (let d = 1; d <= maxd; d++) {
    let last = -1e9;
    for (const b of Object.keys(g.blocks).filter((k) => depth[k] === d).sort((p, q) => mean(p) - mean(q))) {
      const h = Math.max(46, 18 * g.block_inputs[b].length + 14), yy = Math.max(mean(b), last + h / 2 + 10, h / 2 + 4);
      last = yy + h / 2; y[b] = yy;
      idOf[b] = addGate(g.blocks[b].toUpperCase(), 20 + PW + 80 + (d - 1) * colw, yy);
    }
  }
  for (const b of Object.keys(g.blocks)) {
    for (const [r, neg] of g.block_inputs[b]) {
      if (neg) { const n = addGate("NOT", E.gates[idOf[b]].x - 62, y[r], true); E.wires.push({ from: idOf[r], to: n }, { from: n, to: idOf[b] }); }
      else E.wires.push({ from: idOf[r], to: idOf[b] });
    }
  }
  E.wires.push({ from: idOf[g.out_src], to: "out" });
}
function addGate(type, x, y, small) {
  const id = "g" + (++E.seq), n = Object.values(E.gates).filter((q) => q.type === type).length + 1;
  E.gates[id] = { type, x, y, name: type + n, w: type === "NOT" ? 50 : BW };
  return id;
}
function setTyped(on) {
  E.typed = on;
  $("edCard").hidden = on; $("formula").readOnly = !on;
  $("manual").textContent = on ? "Use the diagram" : "Type the formula";
  $("nWrapTyped")?.remove();
  if (on) {
    const w = document.createElement("span"); w.id = "nWrapTyped"; w.className = "tl"; w.innerHTML = "Inputs ";
    const sel = $("nSel").cloneNode(true); sel.id = "nSel2"; sel.value = S.n; sel.onchange = (e) => { $("nSel").value = e.target.value; setN(+e.target.value); };
    w.appendChild(sel); $("formula").parentNode.insertBefore(w, $("formula"));
  }
}
function setN(n) {
  S.n = n;
  S.addr = Array.from({ length: n }, (_, i) => (S.rows[i] ? S.rows[i].inp.value : (S.addr[i] || "")));
  S.orig = S.orig.slice(0, n);
  E.wires = E.wires.filter((w) => !(w.from.startsWith("in") && +w.from.slice(2) >= n));
  buildRows(); changed();
  if (E.typed) $("formula").value = Array.from({ length: n }, (_, i) => "Input" + (i + 1)).join(" or ");
}
function changed() { E.valid = false; if (!E.typed) $("formula").value = ""; draw(); }
function nextLogic() {
  if (!E.typed && !E.valid && !validate()) return;
  const r = call('core.check_formula(args["f"], args["n"])', { f: $("formula").value.trim(), n: S.n });
  if (r.ok) return say(r.ok);
  show(1);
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
  const core = g.type === "NOT" ? parts[0] : parts.join(` ${GATES[g.type]} `);
  if (g.type === "NOT") return `(not ${core})`;
  return NEGATED[g.type] ? `(not (${core}))` : `(${core})`;
}
function validate() {
  const bad = [], label = (id) => (id.startsWith("in") ? "Input" + (+id.slice(2) + 1) : E.gates[id].name);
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

// ---------------------------------------------------------------- drawing and editing the diagram
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function inY(i) { return 14 + ROWH * i + ROWH / 2; }
function height() { return Math.max(260, S.n * ROWH + 28, ...Object.values(E.gates).map((g) => g.y + 50)); }
function gateH(id) { return E.gates[id].type === "NOT" ? 30 : Math.max(46, 18 * sources(id).length + 14); }
function pos(id) {                      // where a wire leaves this node
  if (id.startsWith("in")) return { x: 20 + PW, y: inY(+id.slice(2)) };
  const g = E.gates[id]; return { x: g.x + g.w, y: g.y };
}
function draw() {
  const box = $("draw"); if (!box || E.typed) return;
  const H = height(), line = css("--accent"), strong = css("--strong"), gate = css("--gate"), field = css("--field"), sel = "#F97316";
  let s = `<defs><marker id="ah" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="${line}"/></marker><marker id="ahs" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="${sel}"/></marker></defs>`;
  const outX = W - 124, outY = H / 2;
  E.wires.forEach((w, i) => {
    const a = pos(w.from); let bx, by;
    if (w.to === "out") { bx = outX; by = outY; }
    else { const g = E.gates[w.to], src = sources(w.to), h = gateH(w.to), j = src.indexOf(w.from); bx = g.x; by = g.y - h / 2 + (j + 1) * h / (src.length + 1); }
    const lane = w.to === "out" ? 0 : sources(w.to).indexOf(w.from), k = w.to === "out" ? 1 : sources(w.to).length;
    const mx = Math.max(a.x + 14, bx - 16 - 9 * (k - Math.abs(2 * lane - (k - 1))) / 2), on = E.sel === "w" + i;
    const d = bx - a.x >= 28 ? `M${a.x},${a.y} H${mx} V${by} H${bx}` : `M${a.x},${a.y} h14 V${(a.y + by) / 2 + 30} H${bx - 14} V${by} H${bx}`;
    s += `<path d="${d}" fill="none" stroke="${on ? sel : line}" stroke-width="${on ? 3 : 2}" stroke-linejoin="round" marker-end="url(#${on ? "ahs" : "ah"})"/><path class="hit" data-wire="${i}" d="${d}" fill="none" stroke="transparent" stroke-width="14"/>`;
  });
  const port = (id, x, y) => `<circle class="port" data-port="${id}" cx="${x}" cy="${y}" r="6.5" fill="${field}" stroke="${line}" stroke-width="2"/>`;
  for (let i = 0; i < S.n; i++) {
    const y = inY(i);
    s += `<rect x="20" y="${y - PH / 2}" width="${PW}" height="${PH}" rx="${PH / 2}" fill="${gate}" stroke="${css("--in")}" stroke-width="2"/><text x="${20 + PW / 2}" y="${y + 4}" text-anchor="middle" font-size="12" fill="${strong}">Input${i + 1}</text>` + port(inId(i), 20 + PW, y);
  }
  s += `<g data-node="out"><rect x="${outX}" y="${outY - PH / 2}" width="104" height="${PH}" rx="${PH / 2}" fill="#10B981" stroke="#10B981" stroke-width="2"/><text x="${outX + 52}" y="${outY + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#04121A">Output1</text></g>`;
  for (const [id, g] of Object.entries(E.gates)) {
    const h = gateH(id), t = g.type.replace(/^X?N(?=AND|OR)/, (m) => m), base = g.type.replace(/^N(?=AND|OR)/, "").replace("XNOR", "XOR");
    const col = E.sel === id ? sel : css({ AND: "--and", OR: "--or", XOR: "--xor", NOT: "--strong" }[base] || "--strong");
    s += `<g class="gate" data-node="${id}"><rect x="${g.x}" y="${g.y - h / 2}" width="${g.w}" height="${h}" rx="8" fill="${gate}" stroke="${col}" stroke-width="${E.sel === id ? 3 : 2}"/><text x="${g.x + g.w / 2}" y="${g.y + 4}" text-anchor="middle" font-size="${g.type === "NOT" ? 11 : 13}" font-weight="700" fill="${strong}">${g.name}</text></g>` + port(id, g.x + g.w, g.y);
  }
  if (E.drag && E.drag.wire) s += `<path d="M${E.drag.x0},${E.drag.y0} L${E.drag.x},${E.drag.y}" stroke="${sel}" stroke-width="2" fill="none" pointer-events="none"/>`;
  box.innerHTML = `<svg id="svg" viewBox="0 0 ${W} ${H}" font-family="Inter, Segoe UI, sans-serif">${s}</svg>`;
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
function wireEditor() {
  const box = $("draw");
  box.addEventListener("pointerdown", (e) => {
    const t = e.target; if (!$("svg")) return;
    if (t.dataset.port !== undefined) { const a = pos(t.dataset.port); E.drag = { wire: t.dataset.port, x0: a.x, y0: a.y, ...pt(e) }; }
    else if (t.dataset.wire !== undefined) { E.sel = "w" + t.dataset.wire; draw(); }
    else if (t.closest(".gate")) { const id = t.closest(".gate").dataset.node, p = pt(e), g = E.gates[id]; E.sel = id; E.drag = { move: id, dx: p.x - g.x, dy: p.y - g.y, moved: false }; draw(); }
    else { E.sel = null; draw(); }
    if (E.drag) e.preventDefault();
  });
  window.addEventListener("pointermove", (e) => {
    if (E.drag && E.drag.chip) {                       // a gate dragged in from the list
      if (!$("svg")) return; const r = $("svg").getBoundingClientRect();
      if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const p = pt(e), id = addGate(E.drag.chip, p.x - 43, p.y); E.sel = id; E.drag = { move: id, dx: E.gates[id].w / 2, dy: 0, moved: true, fresh: true }; changed(); }
      return;
    }
    if (!E.drag || !$("svg")) return;
    const p = pt(e);
    if (E.drag.wire) { E.drag.x = p.x; E.drag.y = p.y; draw(); }
    else if (E.drag.move) { const g = E.gates[E.drag.move]; g.x = Math.max(20 + PW + 24, Math.min(W - 124 - g.w - 20, p.x - E.drag.dx)); g.y = Math.max(26, p.y - E.drag.dy); E.drag.moved = true; draw(); }
  });
  window.addEventListener("pointerup", (e) => {
    const d = E.drag; E.drag = null; if (!d) return;
    if (d.chip) { const k = Object.keys(E.gates).length; E.sel = addGate(d.chip, 300 + (k % 4) * 110, 50 + (k % 5) * 44); changed(); }
    else if (d.wire) { connect(d.wire, nodeAt(e)); draw(); }
    else if (d.move && d.moved && !d.fresh) { if (!E.typed) draw(); }
  });
  window.addEventListener("keydown", (e) => { if ((e.key === "Delete" || e.key === "Backspace") && E.sel && document.activeElement.tagName !== "INPUT") { e.preventDefault(); removeSelected(); } });
  $("chips").innerHTML = Object.keys(GATES).map((g) => `<span class="chip" data-g="${g}">${g}</span>`).join("");
  $("chips").addEventListener("pointerdown", (e) => { if (e.target.dataset.g) { E.drag = { chip: e.target.dataset.g }; e.preventDefault(); } });
  $("del").onclick = removeSelected; $("val").onclick = validate;
  $("clear").onclick = () => { E.gates = {}; E.wires = []; E.sel = null; E.seq = 0; say(); changed(); };
}

// ---------------------------------------------------------------- 2 signals
function sigRow(name, role, value, orig) {
  const d = document.createElement("div");
  d.className = "sig";
  d.innerHTML = `<span class="c1">${name}</span><span class="c2">${role}</span><input class="inp mono c3" spellcheck="false"><span class="c4"></span>`;
  const inp = d.querySelector("input"), src = d.querySelector(".c4");
  inp.value = value;
  const mark = () => { src.textContent = !inp.value.trim() ? "" : (orig && inp.value === orig ? "from the file" : "typed by you"); };
  inp.addEventListener("input", mark); mark();
  return { el: d, inp, mark };
}
function buildRows() {
  const keepCmd = S.cmd ? S.cmd.inp.value : "", keepOut = S.out ? S.out.inp.value : "";
  $("rows").innerHTML = ""; $("rows2").innerHTML = "";
  S.rows = S.addr.map((a, i) => sigRow("Input" + (i + 1), "Control", a, S.orig[i] || ""));
  S.rows.forEach((r) => $("rows").appendChild(r.el));
  S.out = sigRow("Output1", "Assess", S.outAddr !== null ? S.outAddr : keepOut, S.outOrig || ""); S.outAddr = null;
  S.cmd = sigRow("Send1", "Command", keepCmd, "");
  $("rows2").appendChild(S.out.el); $("rows2").appendChild(S.cmd.el);
  setType(S.type);
}
function setType(t) {
  S.type = t;
  document.querySelectorAll("#seg button").forEach((b) => b.classList.toggle("a", +b.dataset.t === t));
  if (S.cmd) S.cmd.inp.disabled = t !== 2;
  $("typeHint").textContent = t === 2 ? "" : "The command signal is not used for this test type.";
}
function signals() {
  return { inputs: S.rows.map((r) => r.inp.value.trim()), assess: S.out.inp.value.trim(), command: S.type === 2 ? S.cmd.inp.value.trim() : null };
}
function nextSignals() {
  const g = signals(), need = g.inputs.map((a, i) => ["Input" + (i + 1), a]).concat([["Output1", g.assess]], S.type === 2 ? [["Send1", g.command]] : []);
  const empty = need.filter(([, a]) => !a).map(([n]) => n), bad = need.filter(([, a]) => a && !a.includes("/")).map(([n]) => n);
  if (empty.length) return say("Type the address of " + empty.join(", ") + ".");
  if (bad.length) return say("The address of " + bad.join(", ") + " needs the form Device/LogicalNode.DataObject.");
  show(2); if (S.hasScd) checkScd();
}

// ---------------------------------------------------------------- 3 scd
async function loadScd(file) {
  await putFile(file, "/tmp/station.scd");
  S.hasScd = true; $("scdName").textContent = file.name; checkScd();
}
function checkScd() {
  const g = signals(), all = g.inputs.concat([g.assess], g.command ? [g.command] : []);
  S.scdOk = false;
  const r = call('core.check_scd("/tmp/station.scd", args["a"], args["o"])', { a: all, o: g.assess });
  if (!r.ok) { status("scdSt", "✕ not readable", true); return say("This file is not a readable SCD file."); }
  const [parent, missing] = r.ok;
  $("dut").textContent = parent || "Not found";
  if (missing.length) { status("scdSt", `✕ ${missing.length} not found`, true); return say("Not in the SCD file: " + missing.slice(0, 3).join(", ") + (missing.length > 3 ? " and more." : ".")); }
  if (!parent) { status("scdSt", "✕ device not found", true); return say("No device in the SCD file matches the output signal."); }
  S.scdOk = true; S.parent = parent; status("scdSt", `✓ all ${all.length} signals found`); say();
}

// ---------------------------------------------------------------- 4 generate
function generate() {
  if (!S.hasScd) return say("Choose the SCD file first.");
  checkScd(); if (!S.scdOk) return;
  const name = $("name").value.trim();
  if (!name || /[\\/:*?"<>|]/.test(name)) return say('Give the test plan a name without these characters: \\ / : * ? " < > |');
  const g = signals();
  const r = call('core.make_plan(args["f"], list(args["i"]), args["o"], args["c"], args["t"], "/tmp/station.scd", args["n"])',
    { f: $("formula").value.trim(), i: g.inputs, o: g.assess, c: g.command, t: S.type, n: name });
  if (!r.ok) return say(r.problem || ("The test plan could not be made: " + r.error));
  const [text, steps, problems] = r.ok, valid = problems.length === 0;
  // Windows programs write Windows line ends; do the same so the file equals the one from the Windows program
  S.plan = { name: name + ".json", text: /Win/.test(navigator.platform) ? text.replace(/\n/g, "\r\n") : text };
  $("s0").textContent = steps; $("s1").textContent = S.n; $("s2").textContent = valid ? "✓" : "✕";
  $("s2").style.color = valid ? css("--good") : css("--warn");
  $("resName").textContent = S.plan.name;
  $("log").textContent = [`Read ${g.inputs.length + 1 + (g.command ? 1 : 0)} signal addresses`, `Device under test: ${S.parent}`, "All signal addresses found in the SCD file",
    `Built ${2 ** S.n} input combinations and 1 starting step`, `Made ${S.plan.name}` + (valid ? " and checked its format" : "")].join("\n");
  show(3); download();
}
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([S.plan.text], { type: "application/json" }));
  a.download = S.plan.name; document.body.appendChild(a); a.click(); a.remove();
}
async function example() {
  const get = async (p, n) => new File([await (await fetch(p)).blob()], n);
  await loadPlc(await get("examples/interlocking_FBD_61131-3.xml", "interlocking_FBD_61131-3.xml"));
  S.cmd.inp.value = "AA1D1Q01Q1QB1/CSWI1.Pos"; S.cmd.mark();
  await loadScd(await get("examples/20240610_NUCBX1.scd", "20240610_NUCBX1.scd"));
  S.step = 0; say("Example loaded: the logic, the signals and the SCD file. Choose Next.", "ok");
}

// ---------------------------------------------------------------- wiring
$("nSel").innerHTML = Array.from({ length: 10 }, (_, i) => `<option${i === 1 ? " selected" : ""}>${i + 1}</option>`).join("");
$("plcFile").onchange = (e) => e.target.files[0] && loadPlc(e.target.files[0]);
$("scdFile").onchange = (e) => e.target.files[0] && loadScd(e.target.files[0]);
$("manual").onclick = () => { setTyped(!E.typed); if (E.typed) { if (!$("formula").value) $("formula").value = Array.from({ length: S.n }, (_, i) => "Input" + (i + 1)).join(" or "); } else changed(); say(); };
$("nSel").onchange = (e) => setN(+e.target.value);
$("n0").onclick = nextLogic; $("n1").onclick = nextSignals; $("gen").onclick = generate;
$("b1").onclick = () => show(0); $("b2").onclick = () => show(1); $("again").onclick = () => show(0);
$("dl").onclick = download; $("ex").onclick = example;
document.querySelectorAll("#seg button").forEach((b) => (b.onclick = () => setType(+b.dataset.t)));
$("mode").onchange = (e) => setMode(e.target.checked);
let saved = "dark"; try { saved = localStorage.getItem("itg-mode") || "dark"; } catch (e) { /* default */ }
$("mode").checked = saved !== "light"; wireEditor(); buildRows(); show(0); setMode(saved !== "light");
start().catch((e) => { $("loading").textContent = "The tool could not start in this browser: " + e.message; });
