"use strict";
// Interlocking Test Generator, web version. The logic is the same engine.py as the Windows program,
// run in the browser by Pyodide. No file leaves the computer.
const $ = (id) => document.getElementById(id);
const STEPS = ["Logic", "Signals", "Substation file", "Generate"];
const S = { py: null, plc: null, n: 0, rows: [], type: 2, step: 0, scdOk: false, hasScd: false, plan: null };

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
async function loadPlc(file) {
  await putFile(file, "/tmp/logic.xml");
  const r = call('core.read_plc("/tmp/logic.xml")');
  if (!r.ok) { status("plcSt", "✕ not readable", true); return say(r.problem || "This file is not a PLCopen XML export."); }
  const plc = r.ok;
  if (plc.unsupported.length) {
    status("plcSt", "✕ block not supported", true);
    return say("This logic uses blocks the tool cannot test: " + plc.unsupported.join(", ") + ". It handles AND, OR and XOR.");
  }
  S.plc = plc; S.n = plc.inputs.length;
  $("nWrap").hidden = true;
  $("plcName").textContent = file.name;
  $("formula").value = plc.formula;
  status("plcSt", `✓ ${S.n} input${S.n !== 1 ? "s" : ""}, 1 output`);
  buildRows(plc.inputs.map((d) => d.address), plc.output.address);
  say(); draw();
}
function manual() {
  S.plc = null; $("plcName").textContent = ""; $("plcSt").textContent = "";
  $("nWrap").hidden = false; setN(+$("nSel").value);
}
function setN(n) {
  S.n = n;
  $("formula").value = Array.from({ length: n }, (_, i) => "Input" + (i + 1)).join(" or ");
  buildRows(Array(n).fill(""), ""); draw();
}
function nextLogic() {
  if (!S.n) return say('Choose a file first, or choose "Type the logic".');
  const r = call('core.check_formula(args["f"], args["n"])', { f: $("formula").value.trim(), n: S.n });
  if (r.ok) return say(r.ok);
  show(1);
}
function status(id, text, bad) { $(id).textContent = text; $(id).className = "st" + (bad ? " bad" : ""); }

// ---------------------------------------------------------------- drawing
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function draw() {
  const box = $("draw");
  if (!S.plc) { box.innerHTML = `<div class="empty">${S.n ? "The logic is typed by hand. No diagram." : "Choose a file to see its logic here."}</div>`; return; }
  const g = S.plc.graph, names = S.plc.inputs.map((d) => d.name), W = 900;
  const rowh = 36, pw = 112, ph = 28, bw = 86, H = Math.max(200, names.length * rowh + 16);
  const depth = {}, y = {}, xOut = {};
  const dep = (k) => (k in g.in_ids) ? 0 : (depth[k] ??= 1 + Math.max(0, ...g.block_inputs[k].map(([r]) => dep(r))));
  Object.keys(g.blocks).forEach(dep);
  const maxd = Math.max(0, ...Object.values(depth));
  for (const [k, nm] of Object.entries(g.in_ids)) { y[k] = 8 + rowh * Math.max(0, names.indexOf(nm)) + rowh / 2; xOut[k] = 20 + pw; }
  const colw = Math.max(120, Math.min(190, (W - 20 - pw - 150 - 60) / Math.max(maxd, 1))), geo = {};
  const mean = (b) => g.block_inputs[b].reduce((a, [r]) => a + y[r], 0) / Math.max(g.block_inputs[b].length, 1);
  for (let d = 1; d <= maxd; d++) {
    let last = -1e9;
    for (const b of Object.keys(g.blocks).filter((b) => depth[b] === d).sort((a, c) => mean(a) - mean(c))) {
      const h = Math.max(46, 18 * g.block_inputs[b].length + 14), x = 20 + pw + 60 + (d - 1) * colw;
      const yy = Math.max(mean(b), last + h / 2 + 10, h / 2 + 4);
      last = yy + h / 2; geo[b] = [x, yy, h]; y[b] = yy; xOut[b] = x + bw;
    }
  }
  const line = css("--accent"), strong = css("--strong"), gate = css("--gate"), panel = css("--panel");
  let s = `<defs><marker id="ah" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0,0 L9,4 L0,8 z" fill="${line}"/></marker></defs>`;
  for (const [b, [x, yy, h]] of Object.entries(geo)) {
    const srcs = [...g.block_inputs[b]].sort((a, c) => y[a[0]] - y[c[0]]);
    srcs.forEach(([r, neg], j) => {
      const py = yy - h / 2 + (j + 1) * h / (srcs.length + 1), mx = x - 14 - 9 * (srcs.length - Math.abs(2 * j - (srcs.length - 1))) / 2, x2 = x - (neg ? 9 : 0);
      s += `<path d="M${xOut[r]},${y[r]} H${mx} V${py} H${x2}" fill="none" stroke="${line}" stroke-width="2" stroke-linejoin="round" ${neg ? "" : 'marker-end="url(#ah)"'}/>`;
      if (neg) s += `<circle cx="${x - 4.5}" cy="${py}" r="4.5" fill="${panel}" stroke="${line}" stroke-width="2"/>`;
    });
  }
  const src = g.out_src, xo = Math.max(...Object.values(xOut)) + 50;
  s += `<path d="M${xOut[src]},${y[src]} H${xo}" fill="none" stroke="${line}" stroke-width="2" marker-end="url(#ah)"/>`;
  const pill = (x, yc, w, text, stroke, fill, fg, bold) =>
    `<rect x="${x}" y="${yc - ph / 2}" width="${w}" height="${ph}" rx="${ph / 2}" fill="${fill}" stroke="${stroke}" stroke-width="2"/><text x="${x + w / 2}" y="${yc + 4}" text-anchor="middle" font-size="12" ${bold ? 'font-weight="700"' : ""} fill="${fg}">${text.length > 13 ? text.slice(0, 12) + "…" : text}</text>`;
  s += pill(xo, y[src], 104, S.plc.output.name, "#10B981", "#10B981", "#04121A", true);
  for (const [k, nm] of Object.entries(g.in_ids)) s += pill(20, y[k], pw, nm, css("--in"), gate, strong, false);
  for (const [b, [x, yy, h]] of Object.entries(geo)) {
    const t = g.blocks[b].toUpperCase(), col = css({ AND: "--and", OR: "--or", XOR: "--xor" }[t] || "--strong");
    s += `<rect x="${x}" y="${yy - h / 2}" width="${bw}" height="${h}" rx="8" fill="${gate}" stroke="${col}" stroke-width="2"/><text x="${x + bw / 2}" y="${yy + 4}" text-anchor="middle" font-size="13" font-weight="700" fill="${strong}">${t}</text>`;
  }
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" font-family="Inter, Segoe UI, sans-serif">${s}</svg>`;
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
function buildRows(addresses, out) {
  $("rows").innerHTML = ""; $("rows2").innerHTML = "";
  S.rows = addresses.map((a, i) => sigRow("Input" + (i + 1), "Control", a, a));
  S.rows.forEach((r) => $("rows").appendChild(r.el));
  const keepCmd = S.cmd ? S.cmd.inp.value : "";
  S.out = sigRow("Output1", "Assess", out, out); S.cmd = sigRow("Send1", "Command", keepCmd, "");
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
$("manual").onclick = manual; $("nSel").onchange = (e) => setN(+e.target.value);
$("n0").onclick = nextLogic; $("n1").onclick = nextSignals; $("gen").onclick = generate;
$("b1").onclick = () => show(0); $("b2").onclick = () => show(1); $("again").onclick = () => show(0);
$("dl").onclick = download; $("ex").onclick = example;
document.querySelectorAll("#seg button").forEach((b) => (b.onclick = () => setType(+b.dataset.t)));
$("mode").onchange = (e) => setMode(e.target.checked);
let saved = "dark"; try { saved = localStorage.getItem("itg-mode") || "dark"; } catch (e) { /* default */ }
$("mode").checked = saved !== "light"; show(0); setMode(saved !== "light");
start().catch((e) => { $("loading").textContent = "The tool could not start in this browser: " + e.message; });
