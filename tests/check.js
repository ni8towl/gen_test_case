// Checks the engine (the ES modules in the folder engine).
//   1. It still gives the reference test plans, byte for byte. A case with "error" in tests/cases.json must be refused
//      with that message, and has no plan in tests/expected. The plans in tests/expected were made by the earlier,
//      Excel based version of the tool; the three plans named example_smart_* and example_every_* were made by the engine of version 2.0.
//      Ten of the plans were made again when the first step began to follow the logic: the logic of these plans
//      blocks with all switches open, or is on with all inputs off.
//   2. The neutral test plan, the StationScout export, the signal model, the logic source and the SCD reader.
// The made-up files are in tests/fixtures.
// Run from the repository root:  npm install --no-save @xmldom/xmldom   then   node tests/check.js
"use strict";
const fs = require("fs"), path = require("path");
const { DOMParser, XMLSerializer } = require("@xmldom/xmldom");
const ROOT = path.dirname(__dirname), read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const expected = (name) => read("tests", "expected", name + ".json").replace(/\r\n/g, "\n");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let ok = true;
const report = (name, good, extra = "") => { ok = ok && !!good; console.log(name.padEnd(44), extra, good ? "identical" : "DIFFERENT"); };
const check = (name, good, extra = "") => { ok = ok && !!good; console.log(name.padEnd(44), extra, good ? "ok" : "WRONG"); };
const fails = (fn, Kind, text) => { try { fn(); } catch (e) { return e instanceof Kind && (!text || e.message.includes(text)); } return false; };

(async () => {
  const Engine = await import("../engine/index.js");          // the engine is an ES module
  // The engine is given the DOMParser to use. No global one is set, as in a tool that brings its own.
  const parse = (text) => Engine.parse(text, DOMParser);
  const scd = parse(read("examples", "20240610_NUCBX1.scd")), cases = JSON.parse(read("tests", "cases.json"));

  // ------------------------------------------------------------------ the reference test plans
  const refused = (fn) => { try { fn(); } catch (e) { if (e instanceof Engine.PlanError) return e.message; throw e; } return null; };
  for (const c of cases) {
    if (c.error) {
      const message = refused(() => Engine.makePlan(c.formula, c.inputs, c.assess, c.command, c.test_type, scd, c.name));
      report(c.name, message === c.error && !fs.existsSync(path.join(ROOT, "tests", "expected", c.name + ".json")), `inputs=${String(c.inputs.length).padStart(2)} refused  `);
      continue;
    }
    const r = Engine.makePlan(c.formula, c.inputs, c.assess, c.command, c.test_type, scd, c.name);
    report(c.name, r.text === expected(c.name) && r.problems.length === 0, `inputs=${String(c.inputs.length).padStart(2)} steps=${String(r.steps).padStart(5)}`);
  }
  const plc = Engine.readPlc(parse(read("examples", "interlocking_FBD_61131-3.xml")));
  report("logic file reader", plc.formula === "(Input1 and (Input2 or (Input3 and Input4 and Input5)) and Input6)" && plc.inputs.length === 6);

  const signals = [["Input1", "AA1D1Q05Q1CBSW/XSWI9.Pos.stVal"], ["Input2", "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal"], ["Input3", "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal"],
    ["Input4", "AA1D1Q05Q1CBSW/XSWI2.Poss.stVal"], ["Input5", "AA1D1Q05Q1CBSW/XSWI1.Pos.stVall"], ["Input6", ""], ["Output1", "AA1D1Q01Q1QB1.EnaCls"], ["Send1", "AA1D1Q01Q1QB1/CSWI1.Pos"]];
  const wanted = ["Logical node XSWI9 is not in the SCD file.", "", "Same address as Input2.", "Data object Poss is not in logical node XSWI2.",
    "Data attribute stVall is not in data object Pos.", "No address.", "The address needs the form Device/LogicalNode.DataObject.", ""];
  report("signal check", same(Engine.checkSignals(scd, signals).map((x) => x.problem), wanted));
  const good = plc.inputs.map((d, i) => ["Input" + (i + 1), d.address]).concat([["Output1", plc.output.address]]);
  report("signal check, example", Engine.checkSignals(scd, good).every((x) => x.ok));

  // Smart reduction (MC/DC): every input is shown to change the answer on its own, the answers match the full table,
  // the result is the same every time, and the example gives the minimum of n + 1 combinations.
  function smartOk(formula, n) {
    const rows = Engine.smartRows(formula, n), full = Engine.truthRows(formula, n), key = (c) => c.map(Number).join("");
    const table = new Map(full.map(([c, r]) => [key(c), r])), set = new Map(rows.map((x) => [key(x.combo), x.result]));
    const answersRight = rows.every((x) => table.get(key(x.combo)) === x.result);
    const everyInput = Array.from({ length: n }, (_, i) => rows.some((x) => { const c = x.combo.slice(); c[i] = !c[i]; return set.has(key(c)) && set.get(key(c)) !== x.result; })).every(Boolean);
    return { rows, ok: answersRight && everyInput && same(rows, Engine.smartRows(formula, n)) };
  }
  const ex = smartOk(plc.formula, 6);
  report("smart reduction, example", ex.ok && ex.rows.length === 7, `rows=${ex.rows.length}`);
  let allSmart = true;
  for (const c of cases) {
    let r; try { r = smartOk(c.formula, c.inputs.length); } catch (e) { if (e instanceof Engine.PlanError) continue; throw e; }
    allSmart = allSmart && r.ok && r.rows.length <= 2 * c.inputs.length;
  }
  report("smart reduction, cases", allSmart);
  const COMMAND = "AA1D1Q01Q1QB1/CSWI1.Pos", exInputs = plc.inputs.map((d) => d.address), exOut = plc.output.address;
  const sp = Engine.makePlan(plc.formula, exInputs, exOut, COMMAND, 2, scd, "Interlocking_test", true);
  const results = JSON.parse(sp.text).testCases[0].testSteps.map((s) => s.expected.find((x) => "commandResult" in x).commandResult);
  report("smart reduction, plan", sp.steps === 8 && sp.problems.length === 0 && results.filter((x) => x === "CAR_POSITION_CHANGED").length === 1 && results.filter((x) => x === "CAR_BLOCKED_BY_INTERLOCKING").length === 1, `steps=${sp.steps}`);
  report("smart reduction, switchgear file", sp.text === expected("example_smart_switchgear"));
  report("smart reduction, single point file", Engine.makePlan(plc.formula, exInputs, exOut, null, 1, scd, "Interlocking_test", true).text === expected("example_smart_single_point"));

  // ------------------------------------------------------------------ the neutral test plan
  const exSignals = { control: plc.inputs, assess: plc.output, command: Engine.makeSignal({ role: "command", variable: "Send1", address: COMMAND }) };
  const spec = (testType, method) => ({ name: "Interlocking_test", formula: plc.formula, signals: exSignals, testType, method, origin: "plcopen file", reference: "interlocking_FBD_61131-3.xml" });
  const frozen = JSON.stringify(exSignals);
  const all = Engine.makeTestPlan(spec("switchgear", "every combination"), scd), few = Engine.makeTestPlan(spec("switchgear", "smart reduction"), scd);
  const one = Engine.makeTestPlan(spec("single point", "every combination"), scd), oneFew = Engine.makeTestPlan(spec("single point", "smart reduction"), scd);
  check("plan: the fields", same(Object.keys(all), ["model", "name", "device", "testType", "method", "logic", "signals", "steps"])
    && same([all.model, all.name, all.device, all.testType, all.method], [1, "Interlocking_test", "AA1D1Q01Q1", "switchgear", "every combination"])
    && same(all.logic, { formula: plc.formula, inputs: 6, origin: "plcopen file", reference: "interlocking_FBD_61131-3.xml" })
    && same(Object.keys(all.steps[0]), ["kind", "inputs", "expected", "command", "proves"]));
  check("plan: no word of a test set", !/POS_|CAR_|signalRef|groupType|testCases|commandResult/.test(JSON.stringify([all, few, one, oneFew])));
  check("plan: the signals", same(all.signals.control.map((s) => [s.role, s.variable, s.address, s.source]), exInputs.map((a, i) => ["control", "Input" + (i + 1), a, "codesys"]))
    && same([all.signals.assess.role, all.signals.assess.variable, all.signals.assess.address, all.signals.assess.source], ["assess", "Output1", exOut, "codesys"])
    && same(all.signals.command, { role: "command", variable: "Send1", address: COMMAND, source: "manual", candidate: null }));
  const truth = new Map(Engine.truthRows(plc.formula, 6).map(([c, r]) => [c.join(), r]));
  const rowsRight = (p) => p.steps.slice(1).every((s) => s.kind === "combination" && truth.get(s.inputs.join()) === s.expected);
  check("plan: every combination", all.steps.length === 65 && one.steps.length === 65 && rowsRight(all) && rowsRight(one)
    && same(all.steps.slice(1).map((s) => s.inputs), [...truth.keys()].map((k) => k.split(",").map((v) => v === "true"))), "steps=65");
  check("plan: smart reduction", few.steps.length === 8 && oneFew.steps.length === 8 && rowsRight(few) && rowsRight(oneFew) && !few.steps.slice(1).some((s) => s.inputs.every(Boolean)), "steps=8");
  check("plan: the starting step", same(all.steps[0], { kind: "start", inputs: [true, true, true, true, true, true], expected: true, command: "executed", proves: [] })
    && same(one.steps[0], { kind: "start", inputs: [false, false, false, false, false, false], expected: false, command: null, proves: [] })
    && few.steps[0].inputs.every(Boolean) && !oneFew.steps[0].inputs.some(Boolean));
  const outcomes = (p) => p.steps.map((s) => s.command);
  check("plan: the command outcome", [all, few].every((p) => outcomes(p).filter((c) => c === "executed").length === 1 && outcomes(p).filter((c) => c === "blocked").length === 1
    && outcomes(p).every((c) => ["executed", "blocked", "none"].includes(c)) && p.steps[outcomes(p).indexOf("blocked")].expected === false
    && outcomes(p).indexOf("blocked") === p.steps.findIndex((s) => !s.expected)) && [one, oneFew].every((p) => outcomes(p).every((c) => c === null)));
  // proves: against the named step, only that input differs and the result differs; every input is proved once or more
  const proofRight = (p) => { const done = new Set(); return p.steps.every((s) => s.proves.every(([i, other]) => { done.add(i); const o = p.steps[other];
    return o && o.expected !== s.expected && s.inputs.every((v, j) => (j === i) !== (v === o.inputs[j])); })) && done.size === 6; };
  check("plan: what each step proves", proofRight(few) && proofRight(oneFew) && all.steps.every((s) => s.proves.length === 0));
  check("plan: plain data, input unchanged", same(JSON.parse(JSON.stringify(few)), few) && JSON.stringify(exSignals) === frozen && all.signals.control[0] !== exSignals.control[0]);
  check("plan: test type and method by name", same(Engine.makeTestPlan(spec(2, false), scd), all) && same(Engine.makeTestPlan(spec(1, true), scd), oneFew)
    && same(Engine.TEST_TYPES, ["single point", "switchgear"]) && same(Engine.METHODS, ["every combination", "smart reduction"]));
  check("plan: problems the user can fix", fails(() => Engine.makeTestPlan(spec("other"), scd), Engine.PlanError, "Unknown test type")
    && fails(() => Engine.makeTestPlan({ ...spec(2), method: "other" }, scd), Engine.PlanError, "Unknown method")
    && fails(() => Engine.makeTestPlan({ ...spec(2), formula: "Input1 and" }, scd), Engine.PlanError, "not complete")
    && fails(() => Engine.makeTestPlan({ ...spec(2), signals: { ...exSignals, assess: Engine.withAddress(plc.output, "NOWHERE/CILO1.EnaCls") } }, scd), Engine.PlanError, "Not in the SCD file: NOWHERE/CILO1.EnaCls")
    && fails(() => Engine.buildTestPlan({ ...spec(2), formula: "Input1 or not Input1", signals: Engine.signalsFromAddresses(["A/B.C"], "A/D.E") }), Engine.PlanError, "true for every combination")
    && fails(() => Engine.buildTestPlan({ ...spec(2), signals: Engine.signalsFromAddresses([], "A/D.E") }), Engine.PlanError, "1 to 10 inputs"));
  const two = Engine.signalsFromAddresses(["A/B.C", "A/B.D"], "A/E.F", "A/G.H"), plain = Engine.buildTestPlan({ name: "p", formula: "Input1 and Input2", signals: two, testType: 1 });
  check("plan: no SCD file needed to build", plain.device === null);
  check("plan: what is left out", plain.method === "every combination" && same(plain.logic, { formula: "Input1 and Input2", inputs: 2, origin: "drawn", reference: null }));
  // Smart reduction of a switchgear plan: the row with every switch open is the starting step and is not repeated.
  const and2 = Engine.buildTestPlan({ name: "p", formula: "Input1 and Input2", signals: two, testType: 2, method: true });
  const and2One = Engine.buildTestPlan({ name: "p", formula: "Input1 and Input2", signals: two, testType: 1, method: true });
  check("plan: smart reduction, all open row", same(and2.steps, [{ kind: "start", inputs: [true, true], expected: true, command: "executed", proves: [] },
      { kind: "combination", inputs: [false, true], expected: false, command: "blocked", proves: [[0, 0]] }, { kind: "combination", inputs: [true, false], expected: false, command: "none", proves: [[1, 0]] }])
    && same(and2One.steps.map((s) => s.inputs), [[false, false], [true, true], [false, true], [true, false]]) && same(and2One.steps.map((s) => s.proves), [[], [], [[0, 1]], [[1, 1]]]));
  // The first step follows the logic. It has the same expected value as the combination with the same inputs.
  const sigs = (n) => Engine.signalsFromAddresses(Array.from({ length: n }, (_, i) => "A/B.C" + i), "A/E.F", "A/G.H");
  const build = (formula, n, testType, method) => Engine.buildTestPlan({ name: "p", formula, signals: sigs(n), testType, method });
  const twin = (p) => p.steps.slice(1).filter((s) => same(s.inputs, p.steps[0].inputs));
  const proofs = (p, n) => { const done = new Set(); return p.steps.every((s) => s.proves.every(([i, other]) => { done.add(i); const o = p.steps[other];
    return o && o !== s && o.expected !== s.expected && s.inputs.every((v, j) => (j === i) !== (v === o.inputs[j])); })) && done.size === n; };
  const NAND = "not (Input1 and Input2)", NOR = "not (Input1 or Input2)";
  const blockedOpen = build(NAND, 2, 2, false), blockedOpenFew = build(NAND, 2, 2, true);
  check("start: switchgear that blocks when all open", same(blockedOpen.steps[0], { kind: "start", inputs: [true, true], expected: false, command: "blocked", proves: [] })
    && twin(blockedOpen).length === 1 && twin(blockedOpen)[0] === blockedOpen.steps[4] && twin(blockedOpen)[0].expected === false
    && same(blockedOpen.steps.map((s) => s.command), ["blocked", "executed", "none", "none", "none"]) && same(blockedOpen.steps.map((s) => s.expected), [false, true, true, true, false]));
  check("start: the same with smart reduction", blockedOpenFew.steps[0].expected === false && blockedOpenFew.steps[0].command === "blocked" && twin(blockedOpenFew).length === 0
    && proofs(blockedOpenFew, 2) && blockedOpenFew.steps.some((s) => s.proves.some(([, other]) => other === 0))
    && blockedOpenFew.steps.filter((s) => s.command === "executed").length === 1 && blockedOpenFew.steps.find((s) => s.command === "executed").expected === true
    && blockedOpenFew.steps.every((s) => s.expected === !(s.inputs[0] && s.inputs[1])));
  const onWhenOff = build(NOR, 2, 1, false), onWhenOffFew = build(NOR, 2, 1, true);
  check("start: single point that is on when all off", same(onWhenOff.steps[0], { kind: "start", inputs: [false, false], expected: true, command: null, proves: [] })
    && twin(onWhenOff).length === 1 && twin(onWhenOff)[0] === onWhenOff.steps[1] && onWhenOff.steps[1].expected === true && same(onWhenOff.steps.map((s) => s.expected), [true, true, false, false, false]));
  check("start: the same with smart reduction", onWhenOffFew.steps[0].expected === true && twin(onWhenOffFew).every((s) => s.expected === true) && proofs(onWhenOffFew, 2)
    && onWhenOffFew.steps.every((s) => s.expected === !(s.inputs[0] || s.inputs[1])));
  const startFile = (p) => Engine.toStationScout(p).testCases[0].testSteps.map((s) => s.expected.map((x) => ("value" in x ? x.value : x.commandResult)));
  check("start: in the StationScout file", same(startFile(blockedOpen)[0], ["POS_OFF", "POS_OFF", false, "CAR_BLOCKED_BY_INTERLOCKING"]) && same(startFile(blockedOpen)[4], ["POS_OFF", "POS_OFF", false, "CAR_NO_OPERATION"])
    && same(startFile(blockedOpen)[1], ["POS_ON", "POS_ON", true, "CAR_POSITION_CHANGED"])
    && same(startFile(onWhenOff)[0], ["false", "false", true]) && same(startFile(onWhenOff)[1], ["false", "false", true]) && same(startFile(onWhenOff)[2], [false, true, false]));
  // Smart reduction, switchgear: a proof that the row with every switch open carried is kept at the other row of the pair.
  const moved = build("(Input5 or ((Input3 ^ (Input2 and Input1)) and (Input4 or Input3)))", 5, 2, true);
  check("start: proofs of the all open row are kept", proofs(moved, 5) && twin(moved).length === 0 && moved.steps[0].proves.length === 0
    && moved.steps.some((s) => s.proves.some(([i, other]) => i === 4 && other === 0)));
  let seed = 7, proofsKept = true, withStart = 0; const rnd = (k) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; };
  // a random logic that uses every input once: terms are joined two at a time
  const gen = (n) => { const terms = Array.from({ length: n }, (_, i) => "Input" + (i + 1));
    while (terms.length > 1) { const x = terms.splice(rnd(terms.length), 1)[0], y = terms.splice(rnd(terms.length), 1)[0];
      terms.push((rnd(4) === 0 ? "not " : "") + "(" + x + [" and ", " or ", " ^ ", " or "][rnd(4)] + y + ")"); }
    return terms[0]; };
  let plansBuilt = 0;
  for (let j = 0; j < 300; j++) { const n = 2 + rnd(5), f = gen(n); for (const t of [1, 2]) { plansBuilt++; const p = build(f, n, t, true);
    const table = new Map(Engine.truthRows(f, n).map(([c, r]) => [c.join(), r]));
    proofsKept = proofsKept && proofs(p, n) && p.steps.every((s) => table.get(s.inputs.join()) === s.expected) && (t === 1 || twin(p).length === 0);
    if (p.steps.some((s) => s.proves.some(([, other]) => other === 0))) withStart++; } }
  check("start: proofs hold for random logic", proofsKept && withStart > 20 && plansBuilt === 600, `plans=${plansBuilt}, with a proof against the first step=${withStart}`);
  // A switchgear logic that is never true is refused, as one that is never false is. Single point plans of both are made.
  const NEVER_TRUE = "The output is false for every combination. A switchgear test needs one combination that lets the command go through.";
  const ALWAYS_TRUE = "The output is true for every combination. A switchgear test needs one combination that blocks the command.";
  const refusal = (formula, n, t, m) => refused(() => build(formula, n, t, m));
  check("switchgear: never true is refused", refusal("Input1 and not Input1 and Input2", 2, 2, false) === NEVER_TRUE
    && refusal("not (Input1 or not Input1)", 1, 2, false) === NEVER_TRUE && refusal("Input1 ^ Input1 and Input2 and Input3", 3, 2, false) === NEVER_TRUE
    && refusal("Input1 or not Input1 or Input2", 2, 2, false) === ALWAYS_TRUE
    && refusal("Input1 and not Input1 and Input2", 2, 1, false) === null && refusal("Input1 or not Input1 or Input2", 2, 1, false) === null);
  // With smart reduction both are refused one check earlier: no input changes the answer. This is the same as before.
  check("switchgear: never true, smart reduction and order", refusal("Input1 and not Input1 and Input2", 2, 2, true).startsWith("Input1 never changes the answer")
    && refusal("Input1 or not Input1 or Input2", 2, 2, true).startsWith("Input1 never changes the answer")
    && refused(() => Engine.makePlan("Input1 and not Input1", [exInputs[0]], exOut, COMMAND, 2, scd, "p")) === NEVER_TRUE
    && refused(() => Engine.makePlan("Input1 and not Input1", ["NOWHERE/X.Y"], exOut, COMMAND, 2, scd, "p")) === "Not in the SCD file: NOWHERE/X.Y");
  // Any switchgear plan that is made has exactly one step whose command goes through and one that is blocked.
  let bothOnce = true, sgPlans = 0;
  for (const c of cases) for (const m of [false, true]) {
    let p; try { p = build(c.formula, c.inputs.length, 2, m); } catch (e) { if (e instanceof Engine.PlanError) continue; throw e; }
    sgPlans++; const cmds = p.steps.map((s) => s.command);
    bothOnce = bothOnce && cmds.filter((x) => x === "executed").length === 1 && cmds.filter((x) => x === "blocked").length === 1;
  }
  check("switchgear: one command through, one blocked", bothOnce && sgPlans > 50, `plans=${sgPlans}`);
  // Every case, both test types, both methods: the first step agrees with the logic, and so does every other step.
  let startRight = true, plansTried = 0;
  for (const c of cases) for (const t of [1, 2]) for (const m of [false, true]) {
    let p; try { p = build(c.formula, c.inputs.length, t, m); } catch (e) { if (e instanceof Engine.PlanError) continue; throw e; }
    const table = new Map(Engine.truthRows(c.formula, c.inputs.length).map(([combo, r]) => [combo.join(), r])), s0 = p.steps[0]; plansTried++;
    startRight = startRight && s0.kind === "start" && s0.inputs.every((v) => v === (t === 2)) && p.steps.every((s) => table.get(s.inputs.join()) === s.expected)
      && (m ? proofs(p, c.inputs.length) && (t === 1 || twin(p).length === 0) : twin(p).length === 1)
      && (t === 1 || (p.steps.filter((s) => s.command === "blocked").length === 1 && p.steps.findIndex((s) => s.command === "blocked") === p.steps.findIndex((s) => !s.expected)
        && p.steps.findIndex((s) => s.command === "executed") === p.steps.findIndex((s) => s.expected)));
  }
  check("start: every case follows the logic", startRight && plansTried > 150, `plans=${plansTried}`);

  // The first problem the user sees is the same as in the earlier versions.
  const first = (fn) => { try { fn(); } catch (e) { return e instanceof Engine.PlanError ? e.message : "other: " + e.message; } return "none"; };
  const NOT_IN = "Not in the SCD file: NOWHERE/X.Y", gone = Engine.signalsFromAddresses(["NOWHERE/X.Y"], exOut);
  check("plan: which problem comes first", first(() => Engine.makeTestPlan({ name: "p", formula: "Input1 and", signals: gone, testType: 9 }, scd)) === NOT_IN
    && first(() => Engine.makePlan("Input1 and", ["NOWHERE/X.Y"], exOut, null, 9, scd, "p", true)) === NOT_IN
    && first(() => Engine.makePlan("Input1 and", [], exOut, null, 9, scd, "p")) === "The tool handles 1 to 10 inputs."
    && first(() => Engine.makePlan("Input1 and", [exInputs[0]], exOut, null, 9, scd, "p")).startsWith("The formula is not complete")
    && first(() => Engine.makePlan("Input1", [exInputs[0]], exOut, null, 9, scd, "p")) === "Unknown test type."
    && first(() => Engine.makePlan("Input1 and", [exInputs[0]], exOut, null, 9, scd, "p", true)) === "Unknown test type."
    && first(() => Engine.makePlan("Input1 or not Input1", [exInputs[0]], exOut, null, 2, scd, "p")).startsWith("The output is true for every combination")
    && first(() => Engine.makePlan("Input1 or not Input1", [exInputs[0]], exOut, null, 2, scd, "p", true)).startsWith("Input1 never changes the answer")
    && new Engine.PlanError("x").name === "PlanError");

  // ------------------------------------------------------------------ the StationScout export
  check("export: every combination", Engine.exportStationScout({ ...all, name: "example_from_file" }).text === expected("example_from_file")
    && Engine.exportStationScout(one).text === expected("example_every_single_point"));
  check("export: smart reduction", Engine.exportStationScout(few).text === expected("example_smart_switchgear") && Engine.exportStationScout(oneFew).text === expected("example_smart_single_point"));
  let viaPlan = true;
  for (const c of cases) {
    if (c.error) continue;
    const plan = Engine.makeTestPlan({ name: c.name, formula: c.formula, signals: Engine.signalsFromAddresses(c.inputs, c.assess, c.command), testType: c.test_type, method: "every combination" }, scd);
    const out = Engine.exportStationScout(JSON.parse(JSON.stringify(plan)));           // the plan survives being stored as text
    viaPlan = viaPlan && out.text === expected(c.name) && out.problems.length === 0 && out.steps === plan.steps.length;
  }
  check("export: all cases through the plan", viaPlan, `cases=${cases.filter((c) => !c.error).length}`);
  // The quirk of the single point file: text "false" in the starting step, and in the first combination of "every combination".
  const values = (p, k) => Engine.toStationScout(p).testCases[0].testSteps[k].expected.slice(0, 6).map((x) => x.value);
  const allFalseStep = oneFew.steps.findIndex((s, k) => k > 0 && !s.inputs.some(Boolean));
  check("export: the text \"false\" quirk", values(one, 0).every((v) => v === "false") && values(one, 1).every((v) => v === "false") && values(one, 2).every((v) => typeof v === "boolean")
    && values(oneFew, 0).every((v) => v === "false") && values(oneFew, 1).every((v) => typeof v === "boolean")
    && (allFalseStep < 0 || values(oneFew, allFalseStep).every((v) => v === false)) && Engine.toStationScout(one).testCases[0].testSteps.every((s) => typeof s.expected[6].value === "boolean"));
  const file = Engine.toStationScout(all), fileOne = Engine.toStationScout(one), step0 = file.testCases[0].testSteps[0];
  check("export: switchgear words", step0.ordered === false && file.testCases[0].testSteps.slice(1).every((s) => s.ordered) && step0.expected.slice(0, 6).every((x) => x.value === "POS_OFF")
    && same(step0.expected[7], { signalRef: COMMAND, commandResult: "CAR_POSITION_CHANGED" }) && same(file.testCases[0].signalGroups[2], { groupType: "COMMAND", signalRefs: [COMMAND] })
    && same(file.testCases[0].testSteps[1].expected.slice(0, 6).map((x) => x.value), ["POS_ON", "POS_ON", "POS_ON", "POS_ON", "POS_ON", "POS_ON"]));
  check("export: single point sends no command", same(fileOne.testCases[0].signalGroups[2], { groupType: "COMMAND", signalRefs: [] }) && fileOne.testCases[0].testSteps.every((s) => s.ordered && s.expected.length === 7)
    && one.signals.command.address === COMMAND);
  const odd = Engine.exportStationScout({ ...one, name: "Prüfung é" });
  check("export: text outside ASCII", odd.text.includes('"name": "Pr\\u00fcfung \\u00e9"') && /^[\x00-\x7f]*$/.test(odd.text) && !odd.text.endsWith("\n") && !odd.text.includes("\r"));
  check("export: format check", Engine.formatProblems(file).length === 0 && same(Engine.exportStationScout({ ...all, device: null }).problems, ["parent is missing or has the wrong kind"]));
  check("export: the short way is the same", Engine.makePlan(plc.formula, exInputs, exOut, COMMAND, 2, scd, "Interlocking_test").text === Engine.exportStationScout(all).text);

  // ------------------------------------------------------------------ the signal model
  check("signals: from the example logic file", plc.inputs.every((d, i) => d.role === "control" && d.variable === "Input" + (i + 1) && d.name === "Input" + (i + 1) && d.source === "codesys" && d.candidate === null)
    && plc.output.role === "assess" && plc.output.variable === "Output1" && plc.output.source === "codesys");
  const small = Engine.readPlc(parse(read("tests", "fixtures", "synthetic_logic.xml")));
  check("signals: from a made-up logic file", small.formula === "(Input1 and not (Input2))"
    && same(small.inputs, [{ name: "BreakerOpen", role: "control", variable: "Input1", address: "TESTIED1CTRL/XCBR1.Pos.stVal", source: "codesys", candidate: null },
      { name: "EarthClosed", role: "control", variable: "Input2", address: "", source: null, candidate: null }])
    && same(small.output, { name: "Lock", role: "assess", variable: "Output1", address: "TESTIED1CTRL/CILO1.EnaCls.stVal", source: "codesys", candidate: null }));
  const typed = Engine.withAddress(small.inputs[0], "TESTIED1CTRL/XSWI1.Pos.stVal");
  check("signals: a typed address is manual", typed.source === "manual" && typed.address === "TESTIED1CTRL/XSWI1.Pos.stVal" && typed.variable === "Input1" && small.inputs[0].source === "codesys"
    && Engine.withAddress(typed, "").source === null && Engine.makeSignal({ role: "assess", variable: "Output1", address: "A/B.C" }).source === "manual");
  const fromScl = Engine.makeSignal({ role: "control", variable: "Input1", address: "A/B.C", source: "scl" });
  const both = Engine.withCandidate(small.inputs[0], "TESTIED1CTRL/XSWI1.Pos.stVal", "scl");
  check("signals: the source scl and a candidate", fromScl.source === "scl" && same(both.candidate, { address: "TESTIED1CTRL/XSWI1.Pos.stVal", source: "scl" }) && both.address === small.inputs[0].address
    && both.source === "codesys" && Engine.disagrees(both) && !Engine.disagrees(Engine.withCandidate(both, both.address, "scl")) && !Engine.disagrees(small.inputs[0])
    && Engine.withCandidate(both, "", "scl").candidate === null && same(Engine.withAddress(both, "A/B.C").candidate, both.candidate)
    && same(Engine.makeSignal({ role: "control", variable: "Input1", address: "A/B.C", source: "codesys", candidate: { address: "A/B.D", source: "scl" } }).candidate, { address: "A/B.D", source: "scl" })
    && same(Engine.SOURCES, ["manual", "codesys", "scl"]) && same(Engine.ROLES, ["control", "assess", "command"]));
  check("signals: wrong role or source refused", fails(() => Engine.makeSignal({ role: "input", variable: "Input1" }), TypeError) && fails(() => Engine.makeSignal({ role: "control", variable: "Input1", address: "A/B.C", source: "excel" }), TypeError)
    && fails(() => Engine.makeSignal({ role: "control", variable: "" }), TypeError) && fails(() => Engine.withCandidate(typed, "A/B.C", "guess"), TypeError));
  const group = Engine.signalsFromAddresses(["A/B.C", ""], "A/D.E", null);
  check("signals: from plain addresses", same(group.control.map((s) => [s.variable, s.source]), [["Input1", "manual"], ["Input2", null]]) && group.assess.variable === "Output1" && group.command === null
    && Engine.signalsFromAddresses(["A/B.C"], "A/D.E", "A/F.G").command.variable === "Send1");
  const synthetic = parse(read("tests", "fixtures", "synthetic_xsi_first.scd"));
  check("signals: checked in the model form", same(Engine.checkSignals(synthetic, small.inputs.concat([small.output])).map((x) => [x.name, x.ok, x.problem]),
    [["Input1", true, ""], ["Input2", false, "No address."], ["Output1", true, ""]]));
  const second = Engine.withCandidate(Engine.makeSignal({ role: "control", variable: "Input2", address: "TESTIED1CTRL/XSWI1.Pos.stVal", source: "codesys" }), "TESTIED1CTRL/XSWI2.Pos.stVal", "scl");
  const kept = Engine.buildTestPlan({ name: "p", formula: small.formula, signals: { control: [typed, second], assess: small.output }, testType: 1 });
  const bare = ({ role, variable, address, source, candidate }) => ({ role, variable, address, source, candidate });
  check("signals: kept in the plan with their source", same(kept.signals, { control: [bare(typed), second], assess: bare(small.output), command: null }) && kept.signals.control[1].candidate.source === "scl");
  check("signals: the plan holds its own copies", kept.signals.control[0] !== typed && kept.signals.control[1].candidate !== second.candidate && kept.signals.assess !== small.output && !("name" in kept.signals.assess)
    && all.signals.command !== exSignals.command && all.signals.assess !== exSignals.assess);
  check("signals: wrong group refused", fails(() => Engine.buildTestPlan({ name: "p", formula: small.formula, signals: { control: [typed, typed], assess: small.output }, testType: 1 }), TypeError, "Input2")
    && fails(() => Engine.buildTestPlan({ name: "p", formula: "Input1", signals: { control: [typed], assess: typed }, testType: 1 }), TypeError, "assess")
    && fails(() => Engine.buildTestPlan({ name: "p", formula: "Input1", signals: { control: [typed], assess: small.output, command: small.output }, testType: 2 }), TypeError, "command"));

  // ------------------------------------------------------------------ where the logic came from
  check("logic: the four origins", same(Engine.LOGIC_ORIGINS, ["drawn", "plcopen file", "scl file reference", "scl inline"])
    && Engine.LOGIC_ORIGINS.every((origin) => Engine.makeLogic({ formula: " Input1 ", inputs: 1, origin }).origin === origin)
    && same(Engine.makeLogic({ formula: "Input1 and Input2", inputs: 2 }), { formula: "Input1 and Input2", inputs: 2, origin: "drawn", reference: null })
    && fails(() => Engine.makeLogic({ formula: "Input1", inputs: 1, origin: "excel" }), TypeError) && fails(() => Engine.makeLogic({ formula: "Input1", inputs: 2 }), Engine.PlanError, "does not use Input2"));
  check("logic: the reader does not set the origin", !("origin" in small) && !("origin" in plc)
    && Engine.buildTestPlan({ name: "p", formula: small.formula, signals: Engine.signalsFromAddresses(["A/B.C", "A/B.D"], "A/E.F"), testType: 1, origin: "scl inline" }).logic.origin === "scl inline");

  // ------------------------------------------------------------------ the SCD reader: two corrected faults
  const xsiFirst = Engine.readScd(synthetic);
  check("SCD: xmlns:xsi declared before xmlns", same(xsiFirst.ieds, ["TESTIED1"]) && same([...xsiFirst.nodes], ["TESTIED1CTRL/XCBR1", "TESTIED1CTRL/CSWI1", "TESTIED1CTRL/XSWI1", "TESTIED1CTRL/CILO1"])
    && Engine.checkSignals(synthetic, [["Input1", "TESTIED1CTRL/XCBR1.Pos.stVal"], ["Input2", "TESTIED1CTRL/XSWI1.Pos.stVal"], ["Output1", "TESTIED1CTRL/CILO1.EnaCls.stVal"]]).every((x) => x.ok)
    && Engine.makePlan("Input1 and Input2", ["TESTIED1CTRL/XCBR1.Pos.stVal", "TESTIED1CTRL/XSWI1.Pos.stVal"], "TESTIED1CTRL/CILO1.EnaCls.stVal", "TESTIED1CTRL/CSWI1.Pos", 2, synthetic, "p").steps === 5);
  const prefixedDoc = parse(read("tests", "fixtures", "synthetic_prefixed_root.scd")), prefixed = Engine.readScd(prefixedDoc);
  check("SCD: prefixed root, other namespace first", same(prefixed.ieds, ["TESTIED1"]) && same([...prefixed.nodes], ["TESTIED1CTRL/XCBR1", "TESTIED1CTRL/CILO1"])
    && same(Engine.checkSignals(prefixedDoc, [["Input1", "TESTIED1CTRL/XCBR1.Pos.stVal"], ["Input2", "TESTIED1CTRL/XCBR1.Pos.q"], ["Output1", "TESTIED1CTRL/CILO1.EnaCls.stVal"]]).map((x) => x.problem),
      ["", "Data attribute q is not in data object Pos.", ""]));
  const unmappedDoc = parse(read("tests", "fixtures", "synthetic_unmapped_lnode.scd")), unmapped = Engine.readScd(unmappedDoc);
  check("SCD: LNode with iedName None skipped", same([...unmapped.nodes], ["TESTIED1CTRL/XCBR1", "TESTIED1CTRL/CILO1"]) && same(unmapped.ieds, ["TESTIED1"])
    && same(Engine.checkSignals(unmappedDoc, [["Input1", "TESTIED1CTRL/XCBR1.Pos.stVal"], ["Input2", "NoneCTRL/XSWI1.Pos.stVal"], ["Send1", "NoneCTRL/CSWI1.Pos"]]).map((x) => x.problem),
      ["", "Logical node XSWI1 is not in the SCD file.", "Logical node CSWI1 is not in the SCD file."])
    && fails(() => Engine.makePlan("Input1", ["NoneCTRL/XSWI1.Pos.stVal"], "TESTIED1CTRL/CILO1.EnaCls.stVal", null, 1, unmappedDoc, "p"), Engine.PlanError, "Not in the SCD file: NoneCTRL/XSWI1.Pos.stVal"));

  // ------------------------------------------------------------------ reading XML
  // Each document is parsed again here, so the text before is taken from a document no reader has seen.
  const text = (doc) => new XMLSerializer().serializeToString(doc);
  const untouched = (file, use) => { const doc = parse(read("tests", "fixtures", file)), before = text(doc); use(doc); return text(doc) === before && before.length > 500; };
  check("XML: the readers change nothing", untouched("synthetic_xsi_first.scd", (d) => Engine.readScd(d))
    && untouched("synthetic_unmapped_lnode.scd", (d) => Engine.checkSignals(d, [["Input1", "TESTIED1CTRL/XCBR1.Pos.stVal"], ["Output1", "TESTIED1CTRL/CILO1.EnaCls.stVal"]]))
    && untouched("synthetic_prefixed_root.scd", (d) => Engine.makePlan("Input1", ["TESTIED1CTRL/XCBR1.Pos.stVal"], "TESTIED1CTRL/CILO1.EnaCls.stVal", null, 1, d, "p"))
    && untouched("synthetic_logic.xml", (d) => Engine.readPlc(d)));
  let used = 0; class Counting extends DOMParser { parseFromString(...a) { used++; return super.parseFromString(...a); } }
  const quiet = (fn) => { const keep = console.error; console.error = () => {}; try { return fn(); } finally { console.error = keep; } };
  check("XML: the parser is given", typeof globalThis.DOMParser === "undefined" && fails(() => Engine.parse("<a/>"), Error, "no DOMParser")
    && Engine.parse("\uFEFF<a/>", Counting).documentElement.localName === "a" && Engine.parse("<b/>", new Counting()).documentElement.localName === "b" && used === 2
    && quiet(() => fails(() => Engine.parse("<a><b></a>", DOMParser), Error, "not XML")));
  globalThis.DOMParser = DOMParser;
  check("XML: or the global one is used", Engine.parse("<c/>").documentElement.localName === "c");
  delete globalThis.DOMParser;

  console.log(ok ? "ALL IDENTICAL" : "DIFFERENCES FOUND");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); console.log("DIFFERENCES FOUND"); process.exit(1); });
