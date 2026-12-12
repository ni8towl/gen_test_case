"use strict";
// Interlocking Test Generator: the logic.
// Turns a logic formula and a list of IEC 61850 signal addresses into a JSON test plan
// with one test step for every combination of the inputs. No other library is used.
// It follows engine.py line by line in behaviour: the same inputs give the same file, byte for byte.
const Engine = (() => {
  const PLAN_VERSION = "1.2", MAX_INPUTS = 10, SINGLE_POINT = 1, SWITCHGEAR = 2;
  const SUPPORTED_BLOCKS = ["AND", "OR", "XOR"];

  // A problem the user can fix. The message is written for the user.
  class PlanError extends Error {}

  // ------------------------------------------------------------------ the formula
  const inputNames = (n) => Array.from({ length: n }, (_, i) => "Input" + (i + 1));
  const INCOMPLETE = "The formula is not complete. Use Input names with and, or, not and brackets.";
  const FOREIGN = "The formula can use Input names, and, or, not, ^ and brackets only.";

  // Reads the formula into a tree. Grammar, loosest first: or, and, not, ^, then a name or brackets.
  function parseFormula(formula) {
    const text = formula.trim(), tokens = [];
    const re = /\s+|([A-Za-z_][A-Za-z0-9_]*)|([()^])|(.)/gy;
    for (let m; (m = re.exec(text));) {
      if (m[3] !== undefined) return { problem: FOREIGN };
      if (m[1] !== undefined) tokens.push(m[1]); else if (m[2] !== undefined) tokens.push(m[2]);
    }
    let i = 0;
    const fail = () => { throw new SyntaxError("formula"); };
    const isName = (t) => t !== undefined && /^[A-Za-z_]/.test(t) && !["and", "or", "not"].includes(t);
    const atom = () => {
      const t = tokens[i];
      if (t === "(") { i++; const e = or(); if (tokens[i] !== ")") fail(); i++; return e; }
      if (isName(t)) { i++; return { name: t }; }
      return fail();
    };
    const xor = () => { let e = atom(); while (tokens[i] === "^") { i++; e = { op: "^", a: e, b: atom() }; } return e; };
    const not = () => { if (tokens[i] === "not") { i++; return { op: "not", a: not() }; } return xor(); };
    const and = () => { let e = not(); while (tokens[i] === "and") { i++; e = { op: "and", a: e, b: not() }; } return e; };
    const or = () => { let e = and(); while (tokens[i] === "or") { i++; e = { op: "or", a: e, b: and() }; } return e; };
    try { const tree = or(); if (i !== tokens.length) fail(); return { tree }; } catch (e) { return { problem: INCOMPLETE }; }
  }
  function namesIn(tree, out = []) {
    if (tree.name) out.push(tree.name); else { namesIn(tree.a, out); if (tree.b) namesIn(tree.b, out); }
    return out;
  }
  // Returns null when the formula is usable for n inputs, else a message for the user.
  function checkFormula(formula, n) {
    const { tree, problem } = parseFormula(formula);
    if (problem) return problem;
    const known = inputNames(n), used = namesIn(tree);
    for (const name of used) {
      if (["True", "False", "None", "if", "else", "in", "is", "lambda"].includes(name)) return FOREIGN;
      if (!known.includes(name)) return `The formula uses a name the tool does not know: ${name}. Use Input1 to Input${n}.`;
    }
    const unused = known.filter((x) => !used.includes(x));
    return unused.length ? "The formula does not use " + unused.join(", ") + "." : null;
  }
  function evaluate(tree, env) {
    if (tree.name) return env[tree.name];
    if (tree.op === "not") return !evaluate(tree.a, env);
    const a = evaluate(tree.a, env);
    if (tree.op === "and") return a && evaluate(tree.b, env);
    if (tree.op === "or") return a || evaluate(tree.b, env);
    return a !== evaluate(tree.b, env);
  }
  // Every combination of n inputs, all false first, with the result of the formula.
  function truthRows(formula, n) {
    const problem = checkFormula(formula, n);
    if (problem) throw new PlanError(problem);
    const tree = parseFormula(formula).tree, names = inputNames(n), rows = [];
    for (let k = 0; k < 2 ** n; k++) {
      const combo = names.map((_, i) => Boolean((k >> (n - 1 - i)) & 1)), env = {};
      names.forEach((name, i) => { env[name] = combo[i]; });
      rows.push([combo, Boolean(evaluate(tree, env))]);
    }
    return rows;
  }


  // Smart reduction (MC/DC): the smallest set of combinations found in which every input is shown to change
  // the answer on its own, with all other inputs held the same. Returns [{combo, result, pairs}] in step order,
  // where pairs lists [input, otherRowIndex] for the inputs this row proves.
  function smartRows(formula, n) {
    const rows = truthRows(formula, n), out = rows.map((r) => r[1]), N = rows.length, bit = (i) => 1 << (n - 1 - i);
    const pairs = [];
    for (let i = 0; i < n; i++) {
      const list = [];
      for (let k = 0; k < N; k++) { const o = k ^ bit(i); if (k < o && out[k] !== out[o]) list.push([k, o]); }
      if (!list.length) throw new PlanError(`Input${i + 1} never changes the answer, so smart reduction cannot show it. Check the logic, or choose every combination.`);
      pairs.push(list);
    }
    let best = null;
    for (let base = N - 1; base >= 0; base--) {
      const order = [base], inSet = new Set([base]), proof = [];
      const add = (k) => { if (!inSet.has(k)) { inSet.add(k); order.push(k); } };
      const done = new Array(n).fill(false);
      for (let i = 0; i < n; i++) { const o = base ^ bit(i); if (out[o] !== out[base]) { add(o); proof.push([i, base, o]); done[i] = true; } }
      while (done.includes(false)) {
        let pick = null;
        for (let i = 0; i < n; i++) {
          if (done[i]) continue;
          for (const [a, b] of pairs[i]) {
            const cost = (inSet.has(a) ? 0 : 1) + (inSet.has(b) ? 0 : 1);
            if (!pick || cost < pick.cost) pick = { cost, i, a, b };
            if (cost === 0) break;
          }
          if (pick && pick.cost === 0) break;
        }
        const first = inSet.has(pick.b) && !inSet.has(pick.a) ? pick.b : pick.a, second = first === pick.a ? pick.b : pick.a;
        add(first); add(second); proof.push([pick.i, first, second]); done[pick.i] = true;
      }
      if (!best || order.length < best.order.length) best = { order, proof };
    }
    return best.order.map((k) => ({ combo: rows[k][0], result: out[k], k,
      pairs: best.proof.filter(([, , b]) => b === k).map(([i, a]) => [i, a]) }));
  }

  // ------------------------------------------------------------------ XML
  function parse(text) {
    let doc;
    try { doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ""), "text/xml"); } catch (e) { doc = null; }
    if (!doc || !doc.documentElement || doc.getElementsByTagName("parsererror").length) throw new Error("not XML");
    return doc;
  }
  const all = (node, name) => Array.from(node.getElementsByTagNameNS("*", name));
  const kids = (node, name) => Array.from(node.childNodes).filter((c) => c.nodeType === 1 && (!name || c.localName === name));
  const attr = (e, name) => { const v = e.getAttribute(name); return v === null || v === undefined ? "" : v; };
  const has = (e, name) => e.hasAttribute(name);

  // ------------------------------------------------------------------ the SCD file
  // Returns the IED names in file order and the logical node addresses used in the substation section.
  // Only elements in the first namespace the file declares are read.
  function readScd(doc) {
    const root = doc.documentElement;
    const decl = Array.from(root.attributes).find((a) => a.name === "xmlns" || a.name.startsWith("xmlns:"));
    const ns = decl ? decl.value : null;
    const mine = (name) => all(doc, name).filter((e) => (e.namespaceURI || null) === ns);
    const ieds = mine("IED").map((e) => attr(e, "name")).filter(Boolean), nodes = new Set();
    for (const e of mine("LNode")) {
      const ied = attr(e, "iedName"), ld = attr(e, "ldInst"), cls = attr(e, "lnClass");
      if (ied && ld && cls) nodes.add(`${ied}${ld}/${attr(e, "prefix")}${cls}${attr(e, "lnInst")}`);
    }
    return { ieds, nodes };
  }
  // The device under test: the first IED whose name is part of the output signal's device part.
  function findDevice(ieds, assess) {
    const devicePart = assess.split("/")[0];
    return ieds.find((name) => devicePart.includes(name)) || null;
  }
  const missingSignals = (nodes, addresses) => addresses.filter((a) => !nodes.has(a.split(".")[0]));

  // ------------------------------------------------------------------ checking the signals one by one
  // Returns the type of each logical node and the type templates, from the IED and template sections.
  function readDataModel(doc) {
    const ns = doc.documentElement.namespaceURI || null, lnTypes = new Map(), kinds = new Map();
    const mine = (node, name) => all(node, name).filter((e) => (e.namespaceURI || null) === ns);
    for (const ied of mine(doc, "IED")) for (const ld of mine(ied, "LDevice")) for (const ln of kids(ld)) {
      if (ln.localName === "LN0" || ln.localName === "LN") lnTypes.set(`${attr(ied, "name")}${attr(ld, "inst")}/${attr(ln, "prefix")}${attr(ln, "lnClass")}${attr(ln, "inst")}`, attr(ln, "lnType"));
    }
    for (const [kind, childTags] of [["LNodeType", ["DO"]], ["DOType", ["SDO", "DA"]], ["DAType", ["BDA"]]]) {
      for (const t of mine(doc, kind)) kinds.set(attr(t, "id"), new Map(kids(t).filter((c) => childTags.includes(c.localName)).map((c) => [attr(c, "name"), attr(c, "type")])));
    }
    return { lnTypes, kinds };
  }
  // signals is a list of [name, address]. Returns one {name, address, ok, problem} for each.
  // doc may be null: then only the checks that need no file are made.
  function checkSignals(doc, signals) {
    const nodes = doc ? readScd(doc).nodes : null, model = doc ? readDataModel(doc) : { lnTypes: new Map(), kinds: new Map() };
    const seen = new Map(), results = [];
    for (const [name, raw] of signals) {
      const address = (raw || "").trim(), problem = signalProblem(name, address, seen, nodes, model);
      if (address && name.startsWith("Input") && !seen.has(address)) seen.set(address, name);
      results.push({ name, address, ok: problem === null, problem: problem || "" });
    }
    return results;
  }
  function signalProblem(name, address, seen, nodes, { lnTypes, kinds }) {
    if (!address) return "No address.";
    const cut = address.indexOf("/"), device = cut < 0 ? address : address.slice(0, cut), parts = (cut < 0 ? "" : address.slice(cut + 1)).split(".");
    if (!device || !parts.every(Boolean)) return "The address needs the form Device/LogicalNode.DataObject.";
    if (name.startsWith("Input") && seen.has(address)) return `Same address as ${seen.get(address)}.`;
    if (nodes === null) return null;
    const node = `${device}/${parts[0]}`;
    if (!nodes.has(node)) {
      return lnTypes.has(node) ? `Logical node ${parts[0]} is in the device, but not in the substation section of the SCD file.` : `Logical node ${parts[0]} is not in the SCD file.`;
    }
    let members = kinds.get(lnTypes.get(node)), parent = "logical node " + parts[0];
    for (let i = 1; i < parts.length; i++) {
      if (!members) return null;                 // the file does not describe this level: nothing to compare with
      if (!members.has(parts[i])) return `${i === 1 ? "Data object" : "Data attribute"} ${parts[i]} is not in ${parent}.`;
      parent = (i === 1 ? "data object " : "data attribute ") + parts[i]; members = kinds.get(members.get(parts[i]));
    }
    return null;
  }

  // ------------------------------------------------------------------ the test plan
  // inputs: addresses of Input1..InputN. command: address or null. Returns the plan as an object.
  function buildPlan(name, formula, inputs, assess, command, testType, parent, smart) {
    if (inputs.length < 1 || inputs.length > MAX_INPUTS) throw new PlanError(`The tool handles 1 to ${MAX_INPUTS} inputs.`);
    const switchgear = testType === SWITCHGEAR;
    if (smart) return buildSmart(name, formula, inputs, assess, command, testType, parent);
    const rows = truthRows(formula, inputs.length);
    let states, results, commands = null;
    if (switchgear) {
      states = [inputs.map(() => "POS_OFF")].concat(rows.map(([combo]) => combo.map((v) => (v ? "POS_OFF" : "POS_ON"))));   // false is a closed switch
      results = [true].concat(rows.map(([, r]) => r));
      if (!results.includes(false)) throw new PlanError("The output is true for every combination. A switchgear test needs one combination that blocks the command.");
      commands = results.map(() => "CAR_NO_OPERATION");
      commands[results.indexOf(true)] = "CAR_POSITION_CHANGED";
      commands[results.indexOf(false)] = "CAR_BLOCKED_BY_INTERLOCKING";
    } else if (testType === SINGLE_POINT) {
      // The starting step and the first combination carry the text "false"; later steps carry true/false values.
      // This keeps the plan identical to the plans made by the earlier versions of the tool.
      const text = inputs.map(() => "false");
      states = [text, text].concat(rows.slice(1).map(([combo]) => combo));
      results = [false].concat(rows.map(([, r]) => r));
    } else throw new PlanError("Unknown test type.");
    return wrapPlan(name, inputs, assess, command, switchgear, parent, states, results, commands);
  }
  // Smart reduction: the starting step, then the rows from smartRows. A row equal to the starting step is not repeated.
  function buildSmart(name, formula, inputs, assess, command, testType, parent) {
    const switchgear = testType === SWITCHGEAR;
    if (!switchgear && testType !== SINGLE_POINT) throw new PlanError("Unknown test type.");
    let rows = smartRows(formula, inputs.length);
    if (switchgear) rows = rows.filter((r) => !r.combo.every(Boolean));
    const states = [switchgear ? inputs.map(() => "POS_OFF") : inputs.map(() => "false")]
      .concat(rows.map((r) => (switchgear ? r.combo.map((v) => (v ? "POS_OFF" : "POS_ON")) : r.combo)));
    const results = [switchgear].concat(rows.map((r) => r.result));
    let commands = null;
    if (switchgear) {
      if (!results.includes(false)) throw new PlanError("The output is true for every combination. A switchgear test needs one combination that blocks the command.");
      commands = results.map(() => "CAR_NO_OPERATION");
      commands[results.indexOf(true)] = "CAR_POSITION_CHANGED";
      commands[results.indexOf(false)] = "CAR_BLOCKED_BY_INTERLOCKING";
    }
    return wrapPlan(name, inputs, assess, command, switchgear, parent, states, results, commands);
  }
  function wrapPlan(name, inputs, assess, command, switchgear, parent, states, results, commands) {
    const testSteps = states.map((state, k) => {
      const expected = inputs.map((a, i) => ({ signalRef: a, value: state[i] }));
      expected.push({ signalRef: assess, value: results[k] });
      if (switchgear && command) expected.push({ signalRef: command, commandResult: commands[k] });
      return { description: "", ordered: !(switchgear && k === 0), expected };
    });
    return { version: PLAN_VERSION, testCases: [{
      name, parent, autoSetControlValues: true, autoAssess: true,
      assessmentLockoutTime: 1.5, autoAssessTimeout: 1.5, switchOperationTime: 1.5,
      signalGroups: [{ groupType: "CONTROL", signalRefs: inputs.slice() }, { groupType: "ASSESS", signalRefs: [assess] },
        { groupType: "COMMAND", signalRefs: switchgear && command ? [command] : [] }],
      testSteps }] };
  }
  // The file text: two spaces of indent, and every character outside ASCII written as \uXXXX.
  function planText(plan) {
    return JSON.stringify(plan, null, 2).replace(/[\u0080-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  }
  // Checks the plan against the import format. Returns a list of problems (empty when it is fine).
  function formatProblems(plan) {
    const bad = [], isText = (v) => typeof v === "string", isBool = (v) => typeof v === "boolean", isNum = (v) => typeof v === "number";
    if (!isText(plan.version)) bad.push("version is not text");
    if (!Array.isArray(plan.testCases)) return bad.concat(["testCases is missing"]);
    for (const c of plan.testCases) {
      for (const [key, test] of [["name", isText], ["parent", isText], ["autoSetControlValues", isBool], ["autoAssess", isBool], ["assessmentLockoutTime", isNum],
        ["autoAssessTimeout", isNum], ["switchOperationTime", isNum], ["signalGroups", Array.isArray], ["testSteps", Array.isArray]]) {
        if (!test(c[key])) bad.push(`${key} is missing or has the wrong kind`);
      }
      for (const g of c.signalGroups || []) {
        if (!["CONTROL", "ASSESS", "COMMAND"].includes(g.groupType) || !Array.isArray(g.signalRefs) || !g.signalRefs.every(isText)) bad.push("a signal group is not valid");
      }
      for (const s of c.testSteps || []) {
        if (!isBool(s.ordered) || !Array.isArray(s.expected)) { bad.push("a test step is not valid"); continue; }
        for (const x of s.expected) {
          const hasValue = "value" in x, hasResult = "commandResult" in x;
          if (!isText(x.signalRef) || hasValue === hasResult || (hasValue && !isText(x.value) && !isBool(x.value)) || (hasResult && !isText(x.commandResult))) bad.push("an expected value is not valid");
        }
      }
    }
    return bad;
  }
  // Returns {text, steps, problems}. scdDoc is the parsed SCD file.
  function makePlan(formula, inputs, assess, command, testType, scdDoc, name, smart) {
    const { ieds, nodes } = readScd(scdDoc);
    const missing = missingSignals(nodes, inputs.concat([assess], command ? [command] : []));
    if (missing.length) throw new PlanError("Not in the SCD file: " + missing.join(", "));
    const plan = buildPlan(name, formula.trim(), inputs.slice(), assess, command, testType, findDevice(ieds, assess), smart);
    return { text: planText(plan), steps: plan.testCases[0].testSteps.length, problems: formatProblems(plan) };
  }

  // ------------------------------------------------------------------ the logic file (PLCopen XML)
  function buildExpression(id, inVars, blocks, blockInputs) {
    if (inVars.has(id)) return inVars.get(id);
    if (blocks.has(id)) {
      const type = blocks.get(id).toUpperCase();
      const parts = (blockInputs.get(id) || []).map(([ref, neg]) => { const sub = buildExpression(ref, inVars, blocks, blockInputs); return neg ? `not (${sub})` : sub; });
      if (type === "AND") return "(" + parts.join(" and ") + ")";
      if (type === "OR") return "(" + parts.join(" or ") + ")";
      if (type === "XOR") return "(" + parts.join(" ^ ") + ")";
      return `${type}(` + parts.join(", ") + ")";
    }
    return `UNKNOWN(${id})`;
  }
  const firstKid = (e, name) => (e ? kids(e, name)[0] : undefined);
  const connection = (e) => firstKid(firstKid(e, "connectionPointIn"), "connection");
  const firstText = (e) => { const c = e && e.firstChild; return c && (c.nodeType === 3 || c.nodeType === 4) ? c.data : ""; };
  const need = (e, name) => { if (!has(e, name)) throw new Error("missing " + name); return attr(e, name); };
  function parsePou(pou) {
    const inVars = new Map(), outVars = new Map(), blocks = new Map(), blockInputs = new Map(), outConnections = new Map();
    for (const block of all(pou, "block")) {
      const id = need(block, "localId"); blocks.set(id, need(block, "typeName"));
      const inputs = [];
      for (const v of all(block, "variable").filter((x) => x.parentNode.localName === "inputVariables")) {
        const conn = connection(v);
        if (conn) inputs.push([need(conn, "refLocalId"), attr(v, "negated") === "true"]);
      }
      blockInputs.set(id, inputs);
    }
    for (const v of all(pou, "inVariable")) inVars.set(need(v, "localId"), firstText(firstKid(v, "expression")));
    for (const v of all(pou, "outVariable")) {
      const id = need(v, "localId"); outVars.set(id, firstText(firstKid(v, "expression")));
      const conn = connection(v);
      if (conn) outConnections.set(id, need(conn, "refLocalId"));
    }
    return { inVars, outVars, blocks, blockInputs, outConnections };
  }
  // The IEC 61850 address typed in the documentation field of a variable.
  function address61850(variable) {
    const doc = all(variable, "documentation")[0], xhtml = doc && all(doc, "xhtml")[0], text = xhtml ? firstText(xhtml).trim() : "";
    return text.includes("/") || text.includes(".") ? text : "";
  }
  const under = (e, name) => { for (let p = e.parentNode; p && p.nodeType === 1; p = p.parentNode) if (p.localName === name) return p; return null; };
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Reads a PLCopen XML export. Returns the inputs, the output, the formula and the graph to draw.
  function readPlc(doc) {
    const pou = all(doc, "pou").find((p) => all(p, "outVariable").length);
    if (!pou) throw new PlanError("No program with an output was found in this file.");
    const { inVars, outVars, blocks, blockInputs, outConnections } = parsePou(pou);
    if (!outConnections.size) throw new PlanError("The output of the logic is not connected.");
    const inside = (group) => all(pou, "variable").filter((v) => { const g = under(v, group); return g && under(g, "interface"); });
    const inElems = inside("inputVars"), outElems = inside("outputVars");
    let names = inElems.map((e) => need(e, "name"));
    if (!names.length) names = Array.from(new Set(inVars.values())).sort();
    if (names.length > MAX_INPUTS) throw new PlanError(`This logic has ${names.length} inputs. The tool handles up to ${MAX_INPUTS}.`);
    const addr = new Map(inElems.map((e) => [attr(e, "name"), address61850(e)]));
    const [outId, src] = outConnections.entries().next().value, outName = outVars.get(outId);
    const outElem = outElems.find((e) => need(e, "name") === outName);
    const unsupported = Array.from(new Set(Array.from(blocks.values()).filter((t) => !SUPPORTED_BLOCKS.includes(t.toUpperCase())))).sort();
    let formula = buildExpression(src, inVars, blocks, blockInputs);
    // the logic expects the names Input1..InputN
    names.forEach((n, i) => { formula = formula.replace(new RegExp(`\\b${escapeRe(n)}\\b`, "g"), `\0${i}\0`); });
    names.forEach((n, i) => { formula = formula.split(`\0${i}\0`).join(`Input${i + 1}`); });
    return {
      program: attr(pou, "name"),
      inputs: names.map((n) => ({ name: n, address: addr.get(n) || "" })),
      output: { name: outName, address: outElem ? address61850(outElem) : "" },
      formula, unsupported,
      graph: { in_ids: Object.fromEntries(inVars), blocks: Object.fromEntries(blocks), block_inputs: Object.fromEntries(blockInputs), out_src: src },
    };
  }

  return { MAX_INPUTS, PlanError, parse, checkFormula, truthRows, readScd, findDevice, missingSignals, checkSignals, buildPlan, smartRows, planText, formatProblems, makePlan, readPlc };
})();
if (typeof module !== "undefined") module.exports = Engine;
