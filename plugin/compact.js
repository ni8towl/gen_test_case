// Substation Test Toolkit, OpenSCD plugin: the short screen of the Logic test.
//
// The plugin (./index.js) shows the whole website in a frame. Where a frame cannot load, or when the plugin
// address ends in ?screen=compact, it shows this short screen in its place: the logic as a file or a formula,
// the addresses, the signal check, the test type, the method and the download.
// This is not an element. The plugin makes one CompactScreen in a container it owns, and passes on what the
// editor sets: `doc`, `docVersion`, `editCount`, `docName`.
// An editor can change the content of the document and keep the same object. So the screen reads the document
// again whenever the version changes, and reads it once for each version. The lists of the picker, the signal
// check and the plan all work from that one read.
// The screen never changes the document and sends no edit. The test plan is a download.
// The logic is in ../engine, the part with no screen in ./model.js. No file leaves the computer.
import * as Engine from "../engine/index.js";
import * as Model from "./model.js";

const CSS = `
.stt{--bg:#0A0E1A;--panel:#131A2C;--field:#070A13;--line:#3A4668;--strong:#FFFFFF;--text:#DCE2F0;--hint:#B4BDD3;--accent:#06B6D4;--good:#10B981;--warn:#FBBF24;--btn:#24304F;--btnh:#2F3E66;--in:#F97316;--cmd:#FBBF24;--bad:#FCA5A5;--badbg:#2A1620;
  display:block;background:var(--bg);color:var(--text);font:14px/1.4 Inter,"Segoe UI",system-ui,sans-serif;padding:16px 20px;box-sizing:border-box;min-height:100%}
*{box-sizing:border-box}
[hidden]{display:none!important}
.wrap{max-width:1040px;margin:0 auto}
header{display:flex;align-items:baseline;gap:12px;margin-bottom:6px}
h1{color:var(--strong);font-size:19px;margin:0}
.ver{color:var(--hint);font-size:12px}
.doc{font-size:13px;margin:0 0 12px;color:var(--good)}.doc.warn{color:var(--warn)}
section{background:var(--panel);border-radius:10px;padding:12px 16px;margin-bottom:10px}
h2{font-size:12px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:var(--text);margin:0 0 8px}
.line{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px}
.inp{flex:1;min-width:0;min-height:34px;background:var(--field);border:1px solid var(--line);border-radius:7px;color:var(--strong);font:inherit;padding:6px 10px}
.inp:focus{outline:2px solid var(--accent);outline-offset:-1px}
.inp:disabled{color:var(--hint)}
.inp::placeholder{color:var(--hint)}
.mono{font-family:Consolas,"DejaVu Sans Mono",monospace;font-size:13px}
.btn{background:var(--btn);color:var(--strong);border:0;border-radius:7px;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;display:inline-block}
.btn:hover{background:var(--btnh)}.btn:disabled{color:var(--hint);cursor:default;background:var(--btn)}
.btn.p{background:#06B6D4;color:#04121A}.btn.p:hover{background:#22D3EE}
.btn.sm{padding:6px 10px;font-size:13px}
.vh{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}
.pickfile{position:relative}.pickfile:focus-within{outline:2px solid var(--accent);outline-offset:1px}
.st{font-size:13px;font-weight:600;color:var(--good)}.st.bad{color:var(--warn)}
.hint{font-size:13px;color:var(--hint);margin:0}.hint.bad{color:var(--warn)}
.sig{display:flex;align-items:center;gap:10px;padding:3px 0}
.bar{width:6px;height:28px;border-radius:3px;flex:none;background:var(--in)}.bar.out{background:#10B981}.bar.cmd{background:var(--cmd)}
.var{width:150px;flex:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.var b{color:var(--strong)}.var small{color:var(--hint);margin-left:6px}
.src{width:76px;flex:none;font-size:12px;color:var(--hint)}
.res{width:106px;flex:none;font-size:13px;font-weight:700;color:var(--good)}.res.bad{color:var(--bad)}
.why.alt{background:var(--field);border-left:3px solid var(--accent)}.why .btn{margin-left:8px}
.why{font-size:13px;color:var(--strong);background:var(--badbg);border-radius:6px;padding:5px 10px;margin:0 0 4px 16px}
.picker{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--field);border-radius:8px;padding:8px 10px;margin:2px 0 6px 16px}
.picker .inp{flex:0 1 170px}
select{background:var(--btn);color:var(--strong);border:0;border-radius:7px;padding:7px 8px;font:inherit;max-width:320px}
.seg{display:inline-flex;background:var(--field);border-radius:8px;padding:3px;gap:3px}
.seg button{border:0;background:transparent;color:var(--strong);padding:6px 12px;border-radius:6px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.seg button.a{background:#06B6D4;color:#04121A}
.lab{font-size:13px;color:var(--hint);width:92px;flex:none}
.msg{font-size:13px;color:var(--hint);margin:6px 0 0}.msg.bad{color:var(--warn)}.msg.ok{color:var(--good)}
.result{background:var(--field);border-radius:8px;padding:10px 12px;margin-top:8px;font-size:13px;color:var(--text)}
.result b{color:var(--strong)}.result .line{margin:8px 0 0}
`;

const HTML = `
<div class="wrap">
  <header><h1>Logic test</h1><span class="ver">Substation Test Toolkit, version 2.1</span></header>
  <p class="doc" id="doc"></p>
  <section>
    <h2>1 Logic</h2>
    <div class="line" id="fnRow" hidden><span class="hint">Function</span><select id="fnSel" aria-label="Function of the open document"></select>
      <button class="btn sm" id="planAll" title="One file with a test case for every function that is ready, with the test type and the method chosen below">Plan every ready function</button></div>
    <div class="line"><label class="btn sm pickfile">Open a PLCopen XML file<input type="file" id="file" class="vh" accept=".xml,text/xml,application/xml"></label><span class="st" id="fileSt"></span><select id="blocks" hidden aria-label="Logic block"></select></div>
    <div class="line"><input class="inp mono" id="formula" spellcheck="false" aria-label="Formula" placeholder="or type a formula, for example: Input1 and (Input2 or not Input3)"></div>
    <p class="hint" id="formulaSt"></p>
    <div class="line" id="bdRow" hidden><span class="hint" id="bdText"></span><select id="bdSel" aria-label="BehaviorDescription"></select></div>
  </section>
  <section>
    <h2>2 Signals</h2>
    <div id="rows"></div>
    <div class="picker" id="picker" hidden>
      <input class="inp" id="pf" placeholder="filter the logical nodes" aria-label="Filter the logical nodes" spellcheck="false">
      <select id="pn" aria-label="Logical node"></select><select id="po" aria-label="Data object"></select><select id="pa" aria-label="Data attribute"></select>
      <button class="btn p sm" id="pu">Use</button><button class="btn sm" id="pc">Close</button>
    </div>
    <p class="hint" id="sum"></p>
  </section>
  <section>
    <h2>3 Test</h2>
    <div class="line"><span class="lab">Signal type</span><span class="seg" id="type"><button data-v="switchgear">Switchgear</button><button data-v="single point">Single point</button></span></div>
    <div class="line"><span class="lab">Method</span><span class="seg" id="method"><button data-v="every combination">Every combination</button><button data-v="smart reduction">Smart reduction</button></span></div>
  </section>
  <section>
    <h2>4 Test plan</h2>
    <div class="line"><input class="inp" id="name" aria-label="Name of the test plan"><button class="btn p" id="gen">Generate</button></div>
    <div class="result" id="out" hidden><span id="outText"></span><div class="line"><a class="btn sm" id="link">Download the file again</a><button class="btn sm" id="copy">Copy the file text</button></div></div>
    <p class="msg" id="msg"></p>
  </section>
</div>`;

const SOURCE_WORDS = { manual: "manual", codesys: "logic file", scl: "SCL file" };
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const options = (list, chosen) => list.map((v) => `<option value="${esc(v)}"${v === chosen ? " selected" : ""}>${esc(v) || "(none)"}</option>`).join("");

// Reads an XML file as text, in the encoding the file itself declares.
async function xmlText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let enc = "utf-8";
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) enc = "utf-16le";
  else if (bytes[0] === 0xFE && bytes[1] === 0xFF) enc = "utf-16be";
  else { const m = /encoding=["']([\w.-]+)["']/.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 200))); if (m) enc = m[1]; }
  try { return new TextDecoder(enc).decode(bytes); } catch (e) { return new TextDecoder().decode(bytes); }
}
const isPlanError = (e) => e instanceof Engine.PlanError || (e && e.name === "PlanError");

export class CompactScreen {
  #root; #doc = null; #docVersion; #editCount; #docName = "";
  #state = Model.newState(); #reader = Model.makeReader();
  #check = { key: null, value: null }; #rowsKey = null; #picking = null; #plan = null; #url = null;
  #queued = false; #timer = 0; #note = null; #applied = null; #planVersion = null; #planDoc = null; #picker; #pickerFor = { doc: null, version: null };

  /** @param {HTMLElement} root  an empty container, owned by the plugin */
  constructor(root) {
    this.#root = root;
    root.classList.add("stt");
    root.innerHTML = `<style>${CSS}</style>${HTML}`;
    this.#picker = root.querySelector("#picker");            // it moves below the row it belongs to: kept by reference
    this.#wire();
  }
  /** Draws the screen. The plugin calls this when the container is in the page. */
  start() { this.#refresh(); }
  /** The plugin calls this when it leaves the page. */
  stop() { clearTimeout(this.#timer); }

  // ------------------------------------------------------------ what the host sets
  get doc() { return this.#doc; }
  set doc(v) { this.#doc = v || null; this.#changed(); }
  get docVersion() { return this.#docVersion; }
  set docVersion(v) { this.#docVersion = v; this.#changed(); }
  get editCount() { return this.#editCount; }
  set editCount(v) { this.#editCount = v; this.#changed(); }
  get docName() { return this.#docName; }
  set docName(v) { this.#docName = v ? String(v) : ""; this.#changed(); }

  // The host sets several properties in a row: the screen is drawn once, after the last one.
  #changed() {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => { this.#queued = false; this.#refresh(); });
  }
  // One text for the version of the document. Hosts that count edits in editCount are covered too.
  #version() { return String(this.#docVersion) + "|" + String(this.#editCount); }
  #read() { return this.#reader(this.#doc, this.#version()); }
  #el(id) { return id === "picker" ? this.#picker : this.#root.querySelector("#" + id); }

  // ------------------------------------------------------------ the user's actions
  #wire() {
    const $ = (id) => this.#el(id);
    $("file").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await this.#openLogic(f); });
    $("blocks").addEventListener("change", (e) => { if (this.#logic && e.target.value) { this.#useBlock(e.target.value); } });
    $("formula").addEventListener("input", (e) => { this.#set(Model.applyScl(Model.setFormula(this.#state, e.target.value), this.#read())); this.#el("fileSt").textContent = ""; this.#shown = null; this.#blockList(); });
    $("rows").addEventListener("input", (e) => { const k = e.target.dataset.key; if (k) this.#set(Model.setAddress(this.#state, k, e.target.value), true); });
    $("rows").addEventListener("change", (e) => { if (e.target.dataset.key) { clearTimeout(this.#timer); this.#refresh(); } });
    $("rows").addEventListener("click", (e) => {
      const k = e.target.dataset.pick; if (k) return this.#openPicker(this.#picking === k ? null : k);
      if (e.target.dataset.use) this.#set(Model.useCandidate(this.#state, e.target.dataset.use));
    });
    $("pf").addEventListener("input", () => this.#fillPicker("node"));
    $("pn").addEventListener("change", () => this.#fillPicker("object"));
    $("po").addEventListener("change", () => this.#fillPicker("attribute"));
    $("pu").addEventListener("click", () => this.#usePick());
    $("pc").addEventListener("click", () => this.#openPicker(null));
    $("type").addEventListener("click", (e) => { const v = e.target.dataset.v; if (v) this.#set(Model.setTestType(this.#state, v)); });
    $("method").addEventListener("click", (e) => { const v = e.target.dataset.v; if (v) this.#set(Model.setMethod(this.#state, v)); });
    $("name").addEventListener("input", (e) => this.#set(Model.setName(this.#state, e.target.value), true));
    $("gen").addEventListener("click", () => this.#generate());
    $("fnSel").addEventListener("change", (e) => this.#chooseFunction(e.target.value));
    $("planAll").addEventListener("click", () => this.#planAll());
    $("bdSel").addEventListener("change", (e) => { if (e.target.value) this.#set(Model.chooseBehavior(this.#state, e.target.value, this.#read())); });
    $("copy").addEventListener("click", () => this.#copy());
  }
  // A new state: the plan made before no longer fits. `typing` waits a moment before the signals are checked again.
  #set(state, typing = false) {
    // the command of the switch whose interlocking gives Output1, when the command is empty or was suggested before
    state = Model.suggestCommand(state, this.#read());
    if (state === this.#state) return;
    this.#state = state; this.#dropPlan(); this.#note = null;
    clearTimeout(this.#timer);
    if (typing) this.#timer = setTimeout(() => this.#refresh(), 200); else this.#refresh();
  }
  // a file that holds many logic blocks: the list shows them, and the one chosen is read
  #logic = null;
  #shown = null;                                                   // the block of #logic the formula holds, or null
  #blockList() {
    const sel = this.#el("blocks"); if (!this.#logic || this.#logic.names.length < 2) { sel.hidden = true; return; }
    const cur = this.#state.logic && this.#logic.names.includes(this.#shown) ? this.#shown : null;
    sel.hidden = false;
    sel.innerHTML = (cur ? "" : '<option value="">Choose a logic block</option>') + this.#logic.names.map((n) => `<option value="${esc(n)}"${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
  }
  async #openLogic(file) {
    const text = await xmlText(file);                            // the state is taken after the wait, so nothing typed meanwhile is lost
    let doc = null, names = [], problem = null;
    try { doc = Engine.parse(text); names = Engine.logicBlocks(doc); } catch (e) { names = []; if (isPlanError(e)) problem = e.message; }
    if (problem) { this.#logic = null; this.#el("blocks").hidden = true; this.#status("✕ not readable", true); this.#note = { text: problem, kind: "bad" }; return this.#refresh(); }
    this.#logic = doc && names.length ? { doc, name: file.name, names, all: (() => { try { return Engine.readPlcAll(doc); } catch (e) { return []; } })() } : null; this.#shown = null;
    // the function chosen before the file came keeps its place, when a block of the file fits it
    const chosen = this.#chosenFunction(), item = chosen && this.#functionItems().find((x) => x.id === chosen);
    if (item && item.block) return this.#useBlock(item.block, doc, file.name, item.id);
    // the first block that fits a BehaviorDescription of the open document, then the others; the first that can be tested
    const read = this.#read(), fits = read && read.behaviors ? names.filter((n) => read.behaviors.some((b) => b.name.toUpperCase() === String(n).toUpperCase())) : [];
    const order = fits.concat(names.filter((n) => !fits.includes(n)));
    const ok = order.find((n) => { try { return !Engine.readPlc(doc, n).unsupported.length; } catch (e) { return false; } });
    this.#useBlock(this.#logic && names.length > 1 ? ok || order[0] : null, doc, file.name);
  }
  #useBlock(program, doc = this.#logic && this.#logic.doc, fileName = this.#logic && this.#logic.name, pick = null) {
    const sel = this.#el("blocks"), many = !!this.#logic && this.#logic.names.length > 1;
    sel.hidden = !many;
    try {
      if (!doc) throw new Engine.PlanError("This file is not a PLCopen XML export.");
      this.#state = Model.loadLogic(this.#state, doc, fileName, this.#read(), program, pick); this.#applied = this.#read();
      this.#dropPlan(); this.#note = many ? { text: `The file holds ${this.#logic.names.length} logic blocks. This is ${program}; choose another in the list.`, kind: "ok" } : null;
      this.#status(`✓ ${fileName}`); this.#shown = program;
    } catch (e) {
      this.#status("✕ not readable", true);
      this.#note = { text: (many ? `The logic block ${program}: ` : "") + (isPlanError(e) ? e.message : "This file is not a PLCopen XML export."), kind: "bad" };
    }
    this.#blockList();
    this.#refresh();
  }
  // the functions of the open document: choosing one takes the block of the logic file that fits it, or starts a
  // fresh formula with its signals; "New logic, not in the SCD file" binds nothing
  #functionItems() {
    const read = this.#read();
    try { return Model.functionItems(read, this.#logic ? this.#logic.all : []).flatMap((g) => g.bays.flatMap((b) => b.items.map((it) => ({ ...it, voltageLevel: g.voltageLevel, bay: b.bay })))); }
    catch (e) { return []; }
  }
  #chosenFunction() { const s = this.#state; return s.free ? "" : s.bd ? s.bd.key : s.pick || ""; }
  #chooseFunction(id) {
    if (id === "-") return;
    const item = id && this.#functionItems().find((x) => x.id === id);
    if (item && item.block && this.#logic) return this.#useBlock(item.block, this.#logic.doc, this.#logic.name, id);
    this.#shown = null; this.#status("", false);
    this.#set(Model.chooseFunction(this.#state, id, this.#read()));
    this.#note = { text: !id ? "New logic, not in the SCD file. Type the formula and the address of each signal." : `${item ? item.name + ": " + item.note : ""} Its signals come from the open document. Type its formula, or open its logic file.`, kind: "ok" };
    this.#blockList(); this.#refresh();
  }
  #functionList() {
    const items = this.#functionItems(), sel = this.#el("fnSel"), row = this.#el("fnRow");
    row.hidden = !items.length; if (!items.length) return;
    const state = { ready: "ready", addresses: "addresses missing", problem: "cannot be tested", nologic: "no logic block" }, cur = this.#chosenFunction();
    const groups = [];
    for (const it of items) { const label = `${it.voltageLevel ? "Voltage level " + it.voltageLevel : "No voltage level"}, ${it.bay ? "bay " + it.bay : "no bay"}`;
      let g = groups.find((x) => x.label === label); if (!g) groups.push((g = { label, items: [] })); g.items.push(it); }
    const known = this.#state.free || items.some((it) => it.id === cur);
    const opts = (known ? "" : '<option value="-">Choose a function</option>') + groups.map((g) => `<optgroup label="${esc(g.label)}">` + g.items.map((it) =>
      `<option value="${esc(it.id)}"${it.id === cur && !this.#state.free ? " selected" : ""}>${esc(it.where || it.name)} (${esc(it.name)}): ${state[it.state]}</option>`).join("") + "</optgroup>").join("")
      + `<option value=""${this.#state.free ? " selected" : ""}>New logic, not in the SCD file</option>`;
    if (sel.dataset.opts !== opts) { sel.dataset.opts = opts; sel.innerHTML = opts; }
  }
  #status(text, bad) { const st = this.#el("fileSt"); st.textContent = text; st.className = "st" + (bad ? " bad" : ""); }

  // ------------------------------------------------------------ picking an address from the open document
  // The picker belongs to a signal that is on the screen and in use, and to a document with mapped logical nodes.
  #canPick(key, read = this.#read()) {
    return !!key && Model.signalKeys(this.#state).includes(key) && !(key === "cmd" && this.#state.testType !== "switchgear") && read.scl && read.nodes.length > 0;
  }
  #openPicker(key) {
    clearTimeout(this.#timer);
    this.#picking = this.#canPick(key) ? key : null;
    if (this.#picking) { this.#el("pf").value = ""; this.#fillPicker("node"); }
    this.#refresh();
    if (this.#picking) this.#el("pn").focus();
  }
  // The document changed while the picker is open: its lists are read again. A choice that still exists is kept.
  #refillPicker() {
    const pn = this.#el("pn"), po = this.#el("po"), pa = this.#el("pa"), was = [pn.value, po.value, pa.value];
    const has = (select, value) => Array.from(select.options).some((o) => o.value === value);
    this.#fillPicker("node");
    if (has(pn, was[0])) { pn.value = was[0]; this.#fillPicker("object"); }
    if (pn.value === was[0] && has(po, was[1])) { po.value = was[1]; this.#fillPicker("attribute"); if (has(pa, was[2])) pa.value = was[2]; }
  }
  // Fills the lists from `level` down: the logical nodes, the data objects of the chosen node, its data attributes.
  #fillPicker(level) {
    const read = this.#read(), pn = this.#el("pn"), po = this.#el("po"), pa = this.#el("pa");
    if (!this.#canPick(this.#picking, read)) return;
    this.#pickerFor = { doc: this.#doc, version: this.#version() };
    if (level === "node") {
      const filter = this.#el("pf").value.trim().toLowerCase();
      const current = Model.signalAt(this.#state, this.#picking).address.trim().split(".")[0];
      pn.innerHTML = options(read.nodes.filter((n) => !filter || n.toLowerCase().includes(filter)), current);
    }
    if (level !== "attribute") po.innerHTML = options(Model.objectChoices(read, pn.value), this.#picking === "cmd" || this.#picking === "out" || /^o\d+$/.test(this.#picking) ? undefined : "Pos");
    // a command goes to the data object itself; a value that is controlled or checked is most often stVal
    const attributes = Model.attributeChoices(read, pn.value, po.value);
    pa.innerHTML = options([""].concat(attributes), this.#picking === "cmd" ? "" : attributes.includes("stVal") ? "stVal" : "");
  }
  #usePick() {
    const address = Model.pickedAddress(this.#el("pn").value, this.#el("po").value, this.#el("pa").value), key = this.#picking;
    if (!address || !this.#canPick(key)) return;
    this.#picking = null;
    this.#set(Model.setAddress(this.#state, key, address));
  }

  // ------------------------------------------------------------ the plan
  #dropPlan() { this.#plan = null; if (this.#url) { URL.revokeObjectURL(this.#url); this.#url = null; } }
  #generate() {
    clearTimeout(this.#timer);
    this.#dropPlan();
    try {
      // on Windows, write Windows line ends, as the website does
      this.#plan = Model.generate(this.#state, this.#doc, this.#read(), { windows: /Win/.test(navigator.platform) });
      this.#planVersion = this.#version(); this.#planDoc = this.#doc;
      this.#url = URL.createObjectURL(new Blob([this.#plan.text], { type: "application/json" }));
      this.#note = { text: "Test plan ready. The download has started. If no file arrives, use the two buttons above.", kind: "ok" };
    } catch (e) {
      this.#note = { text: isPlanError(e) ? e.message : "The test plan could not be made: " + e.message, kind: "bad" };
    }
    this.#refresh();
    if (this.#plan) this.#download();
  }
  // one file with a test case for every ready function, each under its own device
  #planAll() {
    const ready = this.#logic ? this.#functionItems().filter((it) => it.state === "ready").map((it) => it.id) : [];
    try {
      if (!ready.length) throw new Engine.PlanError(this.#logic ? "No function is ready to test." : "Open the logic file first: each function needs its logic block.");
      const s = this.#state, g = Model.generateMany(this.#doc, this.#read(), this.#logic.doc, this.#logic.name, ready,
        { method: s.method, testType: s.testType, name: !s.name.trim() || s.name.trim() === Model.DEFAULT_NAME ? "Functions" : s.name.trim(), windows: /Win/.test(navigator.platform) });
      const a = document.createElement("a"), url = URL.createObjectURL(new Blob([g.text], { type: "application/json" }));
      a.href = url; a.download = g.fileName; a.hidden = true; this.#root.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      const left = g.skipped.length ? ` Left out: ${g.skipped.map((x) => `${x.name} (${x.why})`).join("; ")}` : "";
      this.#note = { text: `${g.fileName}: ${g.made.length} test case${g.made.length !== 1 ? "s" : ""}, ${g.steps} steps. The download has started.${g.problems.length ? " Format problems: " + g.problems.join(", ") + "." : ""}${left}${g.notes.length ? " " + g.notes.join(" ") : ""}`, kind: g.problems.length || left || g.notes.length ? "bad" : "ok" };
    } catch (e) {
      this.#note = { text: isPlanError(e) ? e.message : "The test plan could not be made: " + e.message, kind: "bad" };
    }
    this.#refresh();
  }
  #download() {
    const a = document.createElement("a");
    a.href = this.#url; a.download = this.#plan.fileName; a.hidden = true;
    this.#root.appendChild(a); a.click(); a.remove();
  }
  async #copy() {
    if (!this.#plan) return;
    try { await navigator.clipboard.writeText(this.#plan.text); this.#note = { text: "The file text is copied.", kind: "ok" }; }
    catch (e) { this.#note = { text: "The browser did not allow the copy. Use the download.", kind: "bad" }; }
    this.#refresh();
  }

  // ------------------------------------------------------------ drawing
  #refresh() {
    if (!this.#root.isConnected) return;
    const read = this.#read(), version = this.#version();
    // a new version of the document: the addresses of its BehaviorDescription are taken again
    if (read !== this.#applied) { this.#applied = read; this.#state = Model.applyScl(this.#state, read); }
    const $ = (id) => this.#el(id), s = this.#state;
    // the document changed under a finished plan: the plan may no longer fit it
    if (this.#plan && (this.#planVersion !== version || this.#planDoc !== this.#doc)) {
      this.#dropPlan(); this.#note = { text: "The document changed. Generate the plan again.", kind: "bad" };
    }

    if (this.#picking && !this.#canPick(this.#picking, read)) this.#picking = null;
    if (this.#picking && (this.#pickerFor.version !== version || this.#pickerFor.doc !== this.#doc)) this.#refillPicker();

    const doc = $("doc");
    doc.className = "doc" + (read.scl && read.nodes.length ? "" : " warn");
    doc.textContent = !read.open ? "No document is open. Open the SCL file of the substation in the editor. Until then, only the form of each address is checked."
      : !read.scl ? "The open document is not an SCL file. Only the form of each address is checked."
      : `${this.#docName ? this.#docName + ": " : "Open document: "}${read.ieds.length} IED${read.ieds.length !== 1 ? "s" : ""}, ${read.nodes.length} mapped logical node${read.nodes.length !== 1 ? "s" : ""}.`
        + (read.nodes.length ? "" : " The substation section maps no logical node to an IED, so no address can be found in it.");

    if ($("formula").value !== s.formula) $("formula").value = s.formula;
    this.#functionList();
    // several BehaviorDescriptions fit the logic (the same interlocking in several bays): the user chooses
    // or, while the BehaviorDescription in use waits for its number of inputs, the ones that fit the formula now
    const offer = s.choices.length > (s.need ? 0 : 1), what = s.logic ? "this logic" : "the formula";
    $("bdRow").hidden = !offer;
    if (offer) {
      $("bdText").textContent = s.need ? `Or use one that fits ${what}:` : s.bd ? `Other BehaviorDescriptions fit ${what} too:` : `${s.choices.length} BehaviorDescriptions of the open document fit ${what}. Choose the one to test:`;
      const label = (k) => { const b = read.behaviors.find((x) => x.id === k); return b ? `${b.name} (${b.path}): ${b.inputs.map((v) => v.varName).join(", ")}; output ${b.outputs.map((v) => v.varName).join(", ")}` : k; };
      const opts = (s.bd ? "" : '<option value="">Choose one</option>') + s.choices.map((k) => `<option value="${esc(k)}"${s.bd && s.bd.key === k ? " selected" : ""}>${esc(label(k))}</option>`).join("");
      if ($("bdSel").dataset.opts !== opts) { $("bdSel").dataset.opts = opts; $("bdSel").innerHTML = opts; }
    }
    const problem = s.formula.trim() ? Engine.checkFormula(s.formula, s.control.length) : null;
    $("formulaSt").className = "hint" + (problem ? " bad" : "");
    $("formulaSt").textContent = problem || (s.formula.trim() ? `${s.control.length} input${s.control.length !== 1 ? "s" : ""}. ${s.origin !== "drawn" ? "Logic read from " + s.reference + "." : "Logic typed here."}${s.bd ? ` Signals from the BehaviorDescription ${s.bd.name} of the open document (${s.bd.path}): ${s.bd.ins.map((v, i) => `Input${i + 1} is ${v}`).join(", ")}, ${(s.bd.outs || [s.bd.out]).map((v, k) => `Output${k + 1} is ${v}`).join(", ")}.`
        : s.need ? ` The BehaviorDescription ${s.needName} has ${s.need} input${s.need !== 1 ? "s" : ""}, and the formula has ${s.control.length}. Use ${s.need} inputs in the formula to use its signals.`
        : read.scl && s.logic && s.logic.format === "IEC 61131-10" && s.choices.length < 2 ? ` The open document has no BehaviorDescription that fits this logic, so it gives no addresses.` : ""}`
      : "Use Input1 to Input10 with and, or, not, ^ and brackets.");

    // the signal check, made once for each version of the document and each set of addresses
    const key = version + "\n" + JSON.stringify([s.testType, Model.signalKeys(s).map((k) => Model.signalAt(s, k).address)]);
    if (this.#check.key !== key || this.#check.doc !== this.#doc) {
      let value;
      try { value = Model.checkState(s, this.#doc, read); } catch (e) { value = { results: [], device: null, ok: false, failed: true }; }
      this.#check = { key, value, doc: this.#doc };
    }
    const check = this.#check.value, switchgear = s.testType === "switchgear";

    const rowsKey = JSON.stringify([s.control.length, s.names, s.outName, s.more.length, s.moreNames, switchgear, this.#picking]);
    if (rowsKey !== this.#rowsKey) {
      this.#rowsKey = rowsKey;
      $("sum").before($("picker"));                              // out of the rows before they are drawn again
      const active = this.#root.getRootNode().activeElement, keep = active && active.dataset.key ? { key: active.dataset.key, a: active.selectionStart, b: active.selectionEnd } : null;
      const row = (k, cls, variable, name, off) => `<div class="sig"><span class="bar ${cls}"></span><span class="var"><b>${variable}</b><small>${name === variable ? "" : esc(name)}</small></span>
<input class="inp mono" data-key="${k}" spellcheck="false" aria-label="Address of ${variable}" value="${esc(Model.signalAt(s, k).address)}" placeholder="${off ? "not used for a single point test" : k === "cmd" ? "optional: type the IEC 61850 address, or pick it" : "type the IEC 61850 address, or pick it"}"${off ? " disabled" : ""}>
<button class="btn sm" data-pick="${k}">${this.#picking === k ? "Close" : "Pick"}</button><span class="src" data-src="${k}"></span><span class="res" data-res="${k}"></span></div><div class="why" data-why="${k}" hidden></div><div class="why alt" data-alt="${k}" hidden></div><span data-slot="${k}"></span>`;
      $("rows").innerHTML = s.control.map((c, i) => row("in" + i, "in", c.variable, s.names[i] || "control")).join("")
        + row("out", "out", "Output1", s.outName || "assess")
        // further outputs written by the same result as Output1
        + s.more.map((m, k) => row("o" + (k + 2), "out", m.variable, (s.moreNames || [])[k] || "same result")).join("")
        + row("cmd", "cmd", "Send1", "command", !switchgear);
      if (keep) { const el = $("rows").querySelector(`input[data-key="${keep.key}"]`); if (el && !el.disabled) { el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch (e) { /* not a text field */ } } }
    }
    const picker = $("picker");
    picker.hidden = !this.#picking;
    // moved only when it is not in place already: a move takes the focus out of it
    const slot = this.#picking ? $("rows").querySelector(`[data-slot="${this.#picking}"]`) : null;
    if (slot && slot.nextSibling !== picker) slot.after(picker);
    if (!slot && $("sum").previousElementSibling !== picker) $("sum").before(picker);

    const byKey = new Map(check.results.map((r) => [r.key, r]));
    for (const k of Model.signalKeys(s)) {
      const sig = Model.signalAt(s, k), r = byKey.get(k), q = (a) => $("rows").querySelector(`[data-${a}="${k}"]`);
      const used = k !== "cmd" || (switchgear && sig.address.trim());
      if (q("key").value !== sig.address) q("key").value = sig.address;
      q("src").textContent = sig.source && sig.address.trim() ? (k === "cmd" && sig.source === "scl" ? "suggested" : SOURCE_WORDS[sig.source]) : "";
      q("res").className = "res" + (r && !r.ok ? " bad" : "");
      q("res").textContent = !used || !r ? "" : r.ok ? (read.scl ? "✓ found" : "✓ form correct") : "✕ problem";
      const note = s.notes[k] && !sig.address.trim() ? s.notes[k] : "";
      q("why").hidden = !(r && !r.ok); q("why").textContent = r && !r.ok ? note || r.problem : "";
      const alt = Engine.disagrees(sig) ? sig.candidate.address : "";
      q("alt").hidden = !alt;
      if (alt && q("alt").dataset.shown !== alt) { q("alt").dataset.shown = alt; q("alt").innerHTML = `The open document gives ${esc(alt)}. <button class="btn sm" data-use="${k}">Use it</button>`; }
      q("pick").disabled = !read.scl || !read.nodes.length || (k === "cmd" && !switchgear);
    }
    const bad = check.results.filter((r) => !r.ok).length, n = check.results.length;
    $("sum").className = "hint" + (read.scl && (bad || !check.device) ? " bad" : "");
    $("sum").textContent = check.failed ? "The open document could not be read."
      : !read.scl ? "Each address has the form Device/LogicalNode.DataObject.DataAttribute."
      : bad ? `${n - bad} of ${n} signals are correct. Correct the problems before you generate the plan.`
      : check.device ? `All ${n} signals are in the open document. Device under test: ${check.device}, found from the Output1 address.`
      : "No device in the open document matches the Output1 address.";

    for (const [id, value] of [["type", s.testType], ["method", s.method]]) for (const b of $(id).querySelectorAll("button")) b.classList.toggle("a", b.dataset.v === value);
    if ($("name").value !== s.name) $("name").value = s.name;

    $("out").hidden = !this.#plan;
    if (this.#plan) {
      const p = this.#plan, link = $("link");
      $("outText").innerHTML = `<b>${esc(p.fileName)}</b>: ${p.steps} steps, ${s.control.length} input${s.control.length !== 1 ? "s" : ""}, device under test ${esc(p.plan.device)}. `
        + (p.problems.length ? "The format check found a problem: " + esc(p.problems.join("; ")) + "." : "The file format is checked.");
      link.href = this.#url; link.download = p.fileName;
    }
    const note = this.#note, msg = $("msg");
    msg.className = "msg" + (note ? " " + note.kind : "");
    msg.textContent = note ? note.text : "The plan is a file for StationScout. The open document is not changed.";
  }
}
