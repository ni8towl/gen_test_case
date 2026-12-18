// Substation Test Toolkit, OpenSCD plugin: everything that is not the screen.
// Plain functions over plain objects. No page code, so the tests run them outside a browser.
// The open document is only read. Nothing here changes it or keeps a part of it.
import * as Engine from "../engine/index.js";

export const DEFAULT_NAME = "Interlocking_test";
const NAME_RULE = /[\\/:*?"<>|]/;
const NAME_RULE_ALL = /[\\/:*?"<>|]/g;

// ---------------------------------------------------------------- the state of the screen
// A state is a plain object. Functions never change the state they are given. They return a new one.
//   formula    the logic over Input1..InputN
//   origin     where the logic came from: "drawn" (typed here) or "plcopen file"
//   reference  the name of the logic file, or null
//   names      the name each input has in the logic file, "" when the formula was typed
//   outName    the name the output has in the logic file, or ""
//   control    one signal of the engine's signal model for each input
//   assess     the signal the test set checks
//   more       further outputs written by the same result (EnaCls beside EnaOpn): Output2, Output3, ...; moreNames their names
//   command    the signal a command goes to. Its address is "" when there is no command.
//   testType   "switchgear" or "single point"
//   method     "every combination" or "smart reduction"
//   name       the name of the test plan
//   spare      the signals of inputs the typed formula no longer names, kept in case it names them again
//   logic      the variable names of the logic file, while the logic is still that file's: {program, inputs, output}
//   bd         the BehaviorDescription of the open document that the logic belongs to: {name, path}, or null
//   notes      why the open document gives no address for a signal, by key ("in0".., "out")
//   choices    the paths of the BehaviorDescriptions that fit the logic, when there are several
//   pick       the path the user chose among them, or null
//   commandOff true when the user emptied the command on purpose: no command is suggested in its place
//   free       true when the user chose "New logic, not in the SCD file": no BehaviorDescription is bound

const controlSignal = (i, address = "", source = "manual") => Engine.makeSignal({ role: "control", variable: "Input" + (i + 1), address, source });

/** @param {number} [n] the number of inputs */
export function newState(n = 2) {
  return {
    formula: "", origin: "drawn", reference: null, names: new Array(n).fill(""), outName: "",
    control: Array.from({ length: n }, (_, i) => controlSignal(i)),
    assess: Engine.makeSignal({ role: "assess", variable: "Output1" }),
    command: Engine.makeSignal({ role: "command", variable: "Send1" }),
    more: [], moreNames: [],
    testType: "switchgear", method: "every combination", name: DEFAULT_NAME, spare: [], logic: null, bd: null, notes: {}, choices: [], pick: null, bind: null, need: 0, free: false, commandOff: false,
  };
}
/** The number of inputs a typed formula names: the highest Input number in it, 0 when there is none or too many. */
export function inputCount(formula) {
  let top = 0;
  for (const m of String(formula).matchAll(/\bInput(\d+)\b/g)) top = Math.max(top, Number(m[1]));
  return top >= 1 && top <= Engine.MAX_INPUTS ? top : 0;
}
/** The same state with n inputs. Addresses already given are kept. */
function withInputs(state, n) {
  if (n === state.control.length) return state;
  // an input that drops out while the formula is being typed keeps its address in `spare`, and gets it back
  const known = state.control.concat(state.spare.slice(state.control.length));
  return { ...state, names: Array.from({ length: n }, (_, i) => state.names[i] || ""),
    control: Array.from({ length: n }, (_, i) => known[i] || controlSignal(i)), spare: known };
}
/**
 * The state after the user typed a formula. The logic is then "drawn": it no longer comes from a file.
 * The number of inputs follows the formula.
 */
export function setFormula(state, formula) {
  const text = String(formula);
  if (text === state.formula) return state;
  const n = inputCount(text) || state.control.length;
  // the addresses stay, and they are the user's now: an address read from the document is "manual" from here on
  const next = withInputs(state, n), clear = (s) => ({ ...(s.source === "scl" ? Engine.makeSignal({ role: s.role, variable: s.variable, address: s.address, source: "manual" }) : s), candidate: null });
  return { ...next, control: next.control.map(clear), assess: clear(next.assess), command: { ...next.command, candidate: null }, more: (next.more || []).map(clear),
    formula: text, origin: "drawn", reference: null, names: new Array(n).fill(""), outName: "", moreNames: (next.more || []).map(() => ""), logic: null, bd: null, notes: {}, choices: [],
    // the formula goes on with the same function: the binding stays, and its variable names decide
    pick: state.pick, bind: state.bind || null };
}
/**
 * The state after a PLCopen XML logic file was opened. An address written in the file gets the source "codesys".
 * Throws a PlanError with a message for the user when the file cannot be used.
 * A file that holds many logic blocks gives the one named by program, or the first.
 * @param {object} state @param {XMLDocument} plcDoc @param {string} fileName @param {object|null} [read] @param {string|null} [program]
 * @param {string|null} [pick]  the function (BehaviorDescription id) chosen for it, when several fit
 */
export function loadLogic(state, plcDoc, fileName, read = null, program = null, pick = null) {
  const plc = Engine.readPlc(plcDoc, program);
  if (plc.unsupported.length) {
    throw new Engine.PlanError((program ? `The logic block ${program} uses` : "This logic uses") + " parts the tool cannot test: " + plc.unsupported.join(", ") + ". It handles AND, OR, XOR and NOT.");
  }
  const own = ({ role, variable, address, source }) => Engine.makeSignal({ role, variable, address, source: source || "manual" });
  const next = { ...state, formula: plc.formula, origin: "plcopen file", reference: fileName || null,
    names: plc.inputs.map((s) => s.name), outName: plc.output.name || "",
    control: plc.inputs.map(own), assess: own(plc.output), spare: [],
    more: (plc.outputs || []).slice(1).map(own), moreNames: (plc.outputs || []).slice(1).map((s) => s.name),
    logic: { program: plc.program || "", inputs: plc.inputs.map((s) => s.name), output: plc.output.name || "", outputs: (plc.outputs || [plc.output]).map((s) => s.name), format: plc.format || "PLCopen XML" }, bd: null, notes: {}, choices: [], pick, bind: null, free: false, commandOff: false };
  return read ? applyScl(next, read) : next;
}
/**
 * Takes the addresses of the BehaviorDescription of the open document that the logic belongs to.
 * An empty address, or one that came from the document before, gets the document's address (source "scl").
 * Any other address stays; when the document gives another one, it is kept beside it as a candidate
 * for the user to accept. Nothing is overwritten.
 * @param {object} state @param {ReturnType<typeof readDocument>} read
 */
export const applyScl = (state, read) => suggestCommand(applyScl0(state, read), read);
/**
 * The command of a switchgear test is not in a BehaviorDescription. When Output1 is an interlocking node (CILO),
 * the document suggests the CSWI of the same switch (source "scl"). Only an empty command, or one suggested
 * before, is filled; one the user typed stays.
 * @param {object} state @param {ReturnType<typeof readDocument>} read
 */
export function suggestCommand(state, read) {
  const cmd = state.command;
  // with no document a suggestion has nothing behind it
  if (!read || !read.scl) return cmd.source === "scl" ? { ...state, command: Engine.makeSignal({ role: cmd.role, variable: cmd.variable }) } : state;
  // an empty command typed by the user is the user's choice (commandOff): no command, nothing suggested in its place
  if (state.testType !== "switchgear" || !(cmd.source === "scl" || (!cmd.address.trim() && !state.commandOff))) return state;
  const c = Engine.suggestCommand(read.commands || new Map(), state.assess.address);
  const next = Engine.makeSignal({ role: cmd.role, variable: cmd.variable, address: c || "", source: c ? "scl" : "manual" });
  return next.address === cmd.address && next.source === cmd.source ? state : { ...state, command: next };
}
function applyScl0(state, read) {
  const base = { ...state, bd: null, notes: {}, choices: [], need: 0, origin: state.origin === "scl file reference" ? "plcopen file" : state.origin,
    control: state.control.map((s) => ({ ...s, candidate: null })), assess: { ...state.assess, candidate: null }, more: (state.more || []).map((s) => ({ ...s, candidate: null })) };
  const logic = state.logic && read.scl && state.logic.inputs.length === state.control.length
    ? { program: state.logic.program, inputs: state.logic.inputs.map((name) => ({ name })), output: { name: state.logic.output },
      outputs: (state.logic.outputs || [state.logic.output]).map((name) => ({ name })) } : null;
  let fits = [], m = null, bind = state.bind || null;
  const n = state.control.length;
  if (logic) { fits = Engine.fittingBehaviors(read.behaviors, logic); m = Engine.matchBehavior(read.behaviors, logic, state.pick); bind = m ? Engine.bindingOf(m) : null; }
  else if (!state.logic && read.scl && !state.free) {
    // no logic file: once bound, the variable names decide; a different number of inputs waits
    if (bind) { const r = Engine.rebindBehavior(read.behaviors, bind, n); if (r.gone) { bind = null; base.pick = null; } else { m = r.m; base.need = r.need; base.needName = r.name; fits = Engine.shapedBehaviors(read.behaviors, n); } }
    // first binding: a BehaviorDescription with one output and as many inputs as the formula, in the order of the file
    if (!bind) { fits = Engine.shapedBehaviors(read.behaviors, n); m = Engine.bindBehavior(read.behaviors, n, base.pick); if (m) bind = Engine.bindingOf(m); }
  }
  base.bind = bind;
  // while a binding waits for its number of inputs, the ones that fit the formula now are offered, even a single one
  if (fits.length > 1 || (base.need && fits.length)) base.choices = fits.map((b) => b.id);
  const take = (s, v) => {
    if (!s.address.trim() || s.source === "scl" || (v.address && s.address.trim() === v.address)) return Engine.makeSignal({ role: s.role, variable: s.variable, address: v.address, source: "scl" });
    return v.address && v.address !== s.address.trim() ? Engine.withCandidate(s, v.address, "scl") : s;
  };
  if (!m) {
    // once the logic is no longer the file's, an address that came from an earlier document is the user's now
    if (!state.logic && read.scl) {
      const mine = (s) => (s.source === "scl" ? Engine.makeSignal({ role: s.role, variable: s.variable, address: s.address, source: "manual" }) : s);
      return unused({ ...base, control: base.control.map(mine), assess: mine(base.assess), more: base.more.map(mine) });
    }
    if (!state.logic || (!state.bd && !read.scl)) return unused(base);
    // addresses that came from a BehaviorDescription no longer have one behind them
    const drop = (s) => (s.source === "scl" ? Engine.makeSignal({ role: s.role, variable: s.variable }) : s);
    return unused({ ...base, control: base.control.map(drop), assess: drop(base.assess), more: base.more.map(drop) });
  }
  const notes = {};
  m.inputs.forEach((v, i) => { if (v.problem) notes["in" + i] = v.problem; });
  if (m.output.problem) notes.out = m.output.problem;
  // the further outputs: as many as the binding has, each taken like Output1
  const outs = (m.outputs || [m.output]).slice(1);
  outs.forEach((v, k) => { if (v.problem) notes["o" + (k + 2)] = v.problem; });
  const more = outs.map((v, k) => take(base.more[k] || Engine.makeSignal({ role: "assess", variable: Engine.outputVariable(k + 1) }), v));
  return { ...base, bd: { name: m.behavior.name, path: m.behavior.path, key: m.behavior.id, ins: m.inputs.map((v) => v.varName), out: m.output.varName, outs: (m.outputs || [m.output]).map((v) => v.varName) }, notes, origin: base.origin === "plcopen file" ? "scl file reference" : base.origin,
    control: base.control.map((s, i) => take(s, m.inputs[i])), assess: take(base.assess, m.output), more, moreNames: outs.map((v) => v.varName) };
}
// a further output with no address and nothing that asks for it (no logic file with several outputs) goes
function unused(st) {
  if (st.logic && st.logic.outputs && st.logic.outputs.length > 1) return st;
  const keep = st.more.map((x) => !!x.address.trim());
  return keep.every(Boolean) ? st : { ...st, more: st.more.filter((_, k) => keep[k]), moreNames: (st.moreNames || []).filter((_, k) => keep[k]) };
}
/** The state after the user chose one of several BehaviorDescriptions that fit the logic. */
export const chooseBehavior = (state, path, read) => applyScl({ ...state, pick: path || null, free: false, bind: state.logic ? state.bind : null }, read);
/**
 * The functions of the open document, grouped by voltage level and bay, each with the block of the logic file that
 * fits it (see Engine.functionList).
 * @param {ReturnType<typeof readDocument>} read @param {object[]} blocks  Engine.readPlcAll of the logic file, or []
 */
export const functionItems = (read, blocks) => (read && read.scl ? Engine.functionList(read.behaviors, blocks) : []);
/**
 * The state after the user chose a function that has no logic block: a fresh logic with its signals from the
 * BehaviorDescription, for the user to type the formula. With id "" the user chose "New logic, not in the SCD
 * file": nothing is bound. The test type, method and plan name stay.
 * @param {object} state @param {string} id @param {ReturnType<typeof readDocument>} read
 */
export function chooseFunction(state, id, read) {
  const b = id ? read.behaviors.find((x) => x.id === id) : null;
  const fresh = { ...newState(b ? Math.max(1, Math.min(10, b.inputs.length)) : state.control.length), testType: state.testType, method: state.method, name: state.name };
  return applyScl(b ? { ...fresh, pick: id } : { ...fresh, free: true }, read);
}
/** The state after the user took the document's address for a signal. */
export function useCandidate(state, key) {
  const s = signalAt(state, key);
  if (!s.candidate) return state;
  const next = Engine.makeSignal({ role: s.role, variable: s.variable, address: s.candidate.address, source: s.candidate.source });
  return withSignal(state, key, next);
}
// a further output: key "o2" is Output2, state.more[0]
const isMore = (key) => /^o\d+$/.test(key), moreAt = (key) => Number(key.slice(1)) - 2;
function withSignal(state, key, next) {
  if (key === "out") return { ...state, assess: next };
  if (key === "cmd") return { ...state, command: next };
  if (isMore(key)) return { ...state, more: state.more.map((x, k) => (k === moreAt(key) ? next : x)) };
  return { ...state, control: state.control.map((x, i) => (i === Number(key.slice(2)) ? next : x)) };
}
/** The signal behind a key of the screen: "in0".."in9", "out", "o2".. (further outputs) or "cmd". */
export function signalAt(state, key) {
  return key === "out" ? state.assess : key === "cmd" ? state.command : isMore(key) ? state.more[moreAt(key)] : state.control[Number(key.slice(2))];
}
/** The keys of the signals on the screen, in order. */
export const signalKeys = (state) => state.control.map((_, i) => "in" + i).concat(["out"], state.more.map((_, k) => "o" + (k + 2)), ["cmd"]);
/** The state after the user typed or picked an address. Its source is then "manual". */
export function setAddress(state, key, address) {
  const next = withSignal(state, key, Engine.withAddress(signalAt(state, key), address, "manual"));
  return key === "cmd" ? { ...next, commandOff: !String(address).trim() } : next;
}
export function setTestType(state, testType) {
  if (!Engine.TEST_TYPES.includes(testType)) throw new TypeError("Unknown test type: " + testType);
  return { ...state, testType };
}
export function setMethod(state, method) {
  if (!Engine.METHODS.includes(method)) throw new TypeError("Unknown method: " + method);
  return { ...state, method };
}
export const setName = (state, name) => ({ ...state, name: String(name) });

/**
 * The signals as the plan takes them: spaces around an address are cut, and each address keeps its source.
 * A command is used in a switchgear test only, and only when it has an address.
 */
export function planSignals(state) {
  const cut = (s) => Engine.makeSignal({ role: s.role, variable: s.variable, address: s.address.trim(), source: s.source || "manual" });
  const command = cut(state.command);
  return { control: state.control.map(cut), assess: cut(state.assess), command: state.testType === "switchgear" && command.address ? command : null,
    assessMore: state.more.map(cut) };
}

// ---------------------------------------------------------------- reading the open document
/**
 * What the screen needs from the open document.
 * @param {XMLDocument|null|undefined} doc
 * @returns {{open: boolean, scl: boolean, ieds: string[], nodes: string[], lnTypes: Map<string, string>, kinds: Map<string, Map<string, string>>, model: object|null}}
 *   open     a document was given
 *   scl      its root element is SCL
 *   ieds     the IED names
 *   nodes    the logical nodes the substation section maps to an IED, as Device/LogicalNode, sorted
 *   lnTypes  the type of each logical node of each IED
 *   kinds    the members of each type in the template section: name to type
 *   model    the same read as the engine's signal check takes it, or null
 *   behaviors  the BehaviorDescriptions of the document, with the address behind each variable
 */
export function readDocument(doc) {
  const none = { open: !!doc, scl: false, ieds: [], nodes: [], lnTypes: new Map(), kinds: new Map(), model: null, behaviors: [], commands: new Map() };
  const root = doc && doc.documentElement;
  if (!root || root.localName !== "SCL") return none;
  const model = Engine.readSignalModel(doc), { ieds, nodes, lnTypes, kinds } = model;
  return { open: true, scl: true, ieds, nodes: Array.from(nodes).sort(), lnTypes, kinds, model, behaviors: Engine.readBehaviors(doc), commands: Engine.commandNodes(doc) };
}
/**
 * A reader that reads the document once for each version. A host can change the content of the document and
 * keep the same object, so the object alone does not say that the content is the same: the version does.
 * @returns {(doc: XMLDocument|null|undefined, version: unknown) => ReturnType<typeof readDocument>}
 */
export function makeReader() {
  let has = false, lastDoc, lastVersion, value;
  return (doc, version) => {
    if (!has || doc !== lastDoc || version !== lastVersion) { value = readDocument(doc); has = true; lastDoc = doc; lastVersion = version; }
    return value;
  };
}
/** The data objects of a mapped logical node, in file order. Empty when the document does not describe them. */
export function objectChoices(read, node) {
  const members = read.kinds.get(read.lnTypes.get(node));
  return members ? Array.from(members.keys()) : [];
}
/** The data attributes (and sub data objects) of a data object of a logical node, in file order. */
export function attributeChoices(read, node, object) {
  const members = read.kinds.get(read.lnTypes.get(node)), inner = members && read.kinds.get(members.get(object));
  return inner ? Array.from(inner.keys()) : [];
}
/** The address of a pick. The data attribute can be left out, as for a command. */
export const pickedAddress = (node, object, attribute) => (node && object ? `${node}.${object}${attribute ? "." + attribute : ""}` : "");

// ---------------------------------------------------------------- the signal check and the plan
/**
 * Checks every signal against the open document.
 * @param {object} state @param {XMLDocument|null} doc  the open document. It is not read here.
 * @param {ReturnType<typeof readDocument>} read
 * @returns {{results: {key: string, name: string, address: string, ok: boolean, problem: string}[], device: string|null, ok: boolean}}
 */
export function checkState(state, doc, read) {
  const g = planSignals(state), list = g.control.concat([g.assess], g.assessMore, g.command ? [g.command] : []);
  const keys = g.control.map((_, i) => "in" + i).concat(["out"], g.assessMore.map((_, k) => "o" + (k + 2)), g.command ? ["cmd"] : []);
  // the document itself is not read here: the check works on what was read of it before
  const results = Engine.checkSignalsIn(read.model, list).map((r, i) => ({ key: keys[i], ...r }));
  const device = read.scl ? Engine.findDevice(read.ieds, g.assess.address) : null;
  return { results, device, ok: read.scl && !!read.model && results.every((r) => r.ok) && !!device };
}
/**
 * Makes the neutral test plan and the StationScout file. Throws a PlanError with a message for the user.
 * @param {object} state @param {XMLDocument|null} doc  the open document. It is not read here.
 * @param {ReturnType<typeof readDocument>} read
 * @param {{windows?: boolean}} [options]  windows: write Windows line ends, as the website does on Windows
 * @returns {{plan: object, fileName: string, text: string, steps: number, problems: string[]}}
 */
export function generate(state, doc, read, { windows = false } = {}) {
  if (!read.open) throw new Engine.PlanError("No document is open. Open the SCL file of the substation in the editor first.");
  if (!read.scl) throw new Engine.PlanError("The open document is not an SCL file.");
  const problem = Engine.checkFormula(state.formula, state.control.length);
  if (problem) throw new Engine.PlanError(problem);
  const name = state.name.trim();
  if (!name || NAME_RULE.test(name)) throw new Engine.PlanError('Give the test plan a name without these characters: \\ / : * ? " < > |');
  const check = checkState(state, doc, read);
  if (!check.results.every((r) => r.ok)) throw new Engine.PlanError("Correct the problems in the signal list first.");
  if (!check.device) throw new Engine.PlanError("No device in the open document matches the Output1 address.");
  const plan = Engine.buildTestPlan({ name, formula: state.formula, signals: planSignals(state), testType: state.testType,
    method: state.method, device: check.device, origin: state.origin, reference: state.reference });
  const { text, steps, problems } = Engine.exportStationScout(plan);
  return { plan, fileName: name + ".json", text: windows ? text.replace(/\n/g, "\r\n") : text, steps, problems };
}
/**
 * One test plan file for many functions of the open document: one test case for each function chosen, built as
 * the single plan would be (its logic block, its BehaviorDescription, the suggested command), each under its own
 * device. A test case is named after its function; when two chosen functions have the same name, the bay (and,
 * if needed, the voltage level) is put in front. A function that cannot be planned is left out, with the reason.
 * @param {XMLDocument} doc  the SCL document @param {ReturnType<typeof readDocument>} read
 * @param {XMLDocument} logicDoc  the logic file @param {string} logicName  its file name
 * @param {string[]} ids  the functions chosen (BehaviorDescription ids)
 * @param {{method?: string, testType?: string, name?: string, windows?: boolean}} [options]
 * @returns {{fileName: string, text: string, steps: number, made: string[], skipped: {name: string, why: string}[], notes: string[], problems: string[]}}
 */
export function generateMany(doc, read, logicDoc, logicName, ids, { method = "every combination", testType = "switchgear", name = "Functions", windows = false } = {}) {
  if (!read.open) throw new Engine.PlanError("No document is open. Open the SCL file of the substation in the editor first.");
  if (!read.scl) throw new Engine.PlanError("The open document is not an SCL file.");
  const fileName = String(name).trim();
  if (!fileName || NAME_RULE.test(fileName)) throw new Engine.PlanError('Give the test plan a name without these characters: \\ / : * ? " < > |');
  const items = functionItems(read, Engine.readPlcAll(logicDoc)).flatMap((g) => g.bays.flatMap((b) => b.items.map((it) => ({ ...it, voltageLevel: g.voltageLevel, bay: b.bay }))));
  const chosen = [...new Set(ids)].map((id) => items.find((it) => it.id === id)).filter(Boolean);
  // Test case names: the function's name; on a clash the bay, then the voltage level, is put in front (empty parts
  // left out), and a number at the end when even that is not unique. Names are made safe before they are compared.
  const safe = (t) => t.replace(NAME_RULE_ALL, "_"), join = (...parts) => safe(parts.filter(Boolean).join("_")).toLowerCase();
  const levels = [(it) => join(it.name), (it) => join(it.bay, it.name), (it) => join(it.voltageLevel, it.bay, it.name)];
  const tally = levels.map((f) => { const m = new Map(); chosen.forEach((it) => m.set(f(it), (m.get(f(it)) || 0) + 1)); return m; });
  const used = new Set();
  const caseName = (it) => {
    const shown = [safe(it.name), safe([it.bay, it.name].filter(Boolean).join("_")), safe([it.voltageLevel, it.bay, it.name].filter(Boolean).join("_"))];
    let base = shown[2];
    for (let k = 0; k < levels.length; k++) if (tally[k].get(levels[k](it)) < 2 && !used.has(shown[k].toLowerCase())) { base = shown[k]; break; }
    let label = base;
    for (let n = 2; used.has(label.toLowerCase()); n++) label = `${base}_${n}`;
    used.add(label.toLowerCase()); return label;
  };
  const plans = [], made = [], skipped = [], notes = [];
  for (const it of chosen) {
    const label = caseName(it);
    if (!it.block) { skipped.push({ name: label, why: it.note || "No logic block of the logic file fits it." }); continue; }
    try {
      let st = loadLogic(newState(), logicDoc, logicName, read, it.block, it.id);
      if (!st.bd || st.bd.key !== it.id) { skipped.push({ name: label, why: `Its logic block ${it.block} does not bind to it.` }); continue; }
      st = applyScl(setName(setMethod(setTestType(st, testType), method), label), read);
      let check = checkState(st, doc, read);
      // a suggested command that the document does not hold is left out, so the function is still planned
      const bad = () => check.results.filter((r) => !r.ok);
      if (bad().length && bad().every((r) => r.key === "cmd") && st.command.source === "scl") {
        notes.push(`${label}: the suggested command ${st.command.address} is not in the SCD file, so the test case has no command.`);
        st = setAddress(st, "cmd", ""); check = checkState(st, doc, read);
      }
      if (bad().length) { const r = bad()[0]; skipped.push({ name: label, why: `${r.name} ${r.address}: ${r.problem}` }); continue; }
      const g = generate(st, doc, read);
      plans.push(g.plan); made.push(st.name);
    } catch (e) {
      if (!(e instanceof Engine.PlanError)) throw e;
      skipped.push({ name: label, why: e.message });
    }
  }
  if (!plans.length) throw new Engine.PlanError("None of the chosen functions can be planned." + (skipped.length ? ` ${skipped[0].name}: ${skipped[0].why}` : ""));
  const r = Engine.exportStationScoutMany(plans);
  return { fileName: fileName + ".json", text: windows ? r.text.replace(/\n/g, "\r\n") : r.text, steps: r.steps, made, skipped, notes, problems: r.problems };
}
