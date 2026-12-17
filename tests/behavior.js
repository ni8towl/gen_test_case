// Checks the reader of the IEC 61131-10 logic file and the reader of the BehaviorDescriptions of an SCL file.
// Hand made test files only (tests/fixtures/synthetic_*). Run from the repository root:
//   npm install --no-save @xmldom/xmldom   then   node tests/behavior.js
// Set BEHAVIOR_SAMPLES to a folder with a logic file and an SCD file saved from S.E.T. to check those too
// (BayInterlock.xml and the .scd file); such files stay outside the repository.
"use strict";
const fs = require("fs"), path = require("path");
const { DOMParser } = require("@xmldom/xmldom");
const ROOT = path.dirname(__dirname), fixture = (n) => fs.readFileSync(path.join(ROOT, "tests", "fixtures", n), "utf8");
let ok = true;
const check = (name, good, extra = "") => { ok = ok && !!good; console.log(name.padEnd(58), extra, good ? "ok" : "WRONG"); };
const refused = (fn) => { try { fn(); } catch (e) { return e && e.name === "PlanError" ? e.message : "other: " + e.message; } return null; };

(async () => {
  const E = await import("../engine/index.js");
  const parse = (t) => E.parse(t, DOMParser);
  const scd = parse(fixture("synthetic_behavior.scd"));

  // ------------------------------------------------------------------ the logic file in the IEC 61131-10 format
  const logic = E.readPlc(parse(fixture("synthetic_logic_61131_10.xml")));
  check("61131-10: read through readPlc", logic.format === "IEC 61131-10" && logic.program === "BayInterlock" && logic.formula === "(Input1 and Input2)"
    && logic.inputs.map((i) => i.name).join() === "QB1_Pos,QB2_Pos" && logic.output.name === "EnaCls" && logic.unsupported.length === 0, logic.formula);
  check("61131-10: no address and no source yet", logic.inputs.every((i) => i.address === "" && i.source === null && i.role === "control") && logic.output.variable === "Output1");
  check("61131-10: the graph can be drawn", JSON.stringify(logic.graph) === JSON.stringify({ in_ids: { 1: "QB1_Pos", 2: "QB2_Pos" }, blocks: { 3: "AND" }, block_inputs: { 3: [["1", false], ["2", false]] }, out_src: "3" }));
  const mixed = E.read61131_10(parse(fixture("synthetic_logic_61131_10_mixed.xml")));
  check("61131-10: NOT block, connector and XOR", mixed.formula === "((Input1 or not (Input2)) ^ Input3)" && mixed.unsupported.length === 0, mixed.formula);
  const rows = E.truthRows(mixed.formula, 3).map((r) => r[1] ? 1 : 0).join("");
  check("61131-10: the truth table is right", rows === [0, 0, 0, 1, 0, 0, 0, 1].map((_, k) => { const a = (k >> 2) & 1, b = (k >> 1) & 1, c = k & 1; return ((a || !b) ? 1 : 0) ^ c; }).join(""), rows);
  check("61131-10: NOT drawn as a negated connection", JSON.stringify(mixed.graph.block_inputs[Object.keys(mixed.graph.blocks).find((k) => mixed.graph.blocks[k] === "OR")]) === JSON.stringify([["a", false], ["b", true]]));
  const timer = fixture("synthetic_logic_61131_10.xml").replace('typeName="AND"', 'typeName="TON"');
  check("61131-10: a block that cannot be tested is named", E.readPlc(parse(timer)).unsupported.join() === "TON");
  const constant = fixture("synthetic_logic_61131_10.xml").replace('identifier="QB2_Pos"', 'identifier="TRUE"');
  check("61131-10: a constant is named", E.readPlc(parse(constant)).unsupported.join().includes("constant (TRUE)"));
  const loose = fixture("synthetic_logic_61131_10.xml").replace('<Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject>', "</ConnectionPointIn></FbdObject>");
  check("61131-10: no connected output", (refused(() => E.readPlc(parse(loose))) || "").startsWith("No function block with a connected output"));
  const broken = fixture("synthetic_logic_61131_10.xml").replace('refConnectionPointOutId="2"', 'refConnectionPointOutId="9"');
  check("61131-10: a connection to nothing", (refused(() => E.readPlc(parse(broken))) || "").startsWith("A connection in the logic leads nowhere."));
  check("61131-10: the PLCopen reader is unchanged", E.readPlc(parse(fixture("synthetic_logic.xml"))).format === undefined);

  // ------------------------------------------------------------------ the BehaviorDescriptions of the SCL file
  const bds = E.readBehaviors(scd);
  check("behaviour: both found, with their place", bds.length === 2 && bds[0].name === "BayInterlock" && bds[0].path === "S1/V1/B1/Interlocking" && bds[1].path === "S1/V1/B2/Pending" && bds[0].format === "IEC 61131");
  check("behaviour: implemented variables get the address", bds[0].inputs.map((v) => v.address).join() === "DEMO1CTRL/XSWI1.Pos.stVal,DEMO1CTRL/XSWI2.Pos.stVal,DEMO1CTRL/XSWI2.Loc.stVal"
    && bds[0].outputs[0].address === "DEMO1CTRL/CILO1.EnaCls.stVal" && bds[0].inputs.every((v) => !v.problem));
  check("behaviour: specified only, the reason is given", bds[1].inputs[0].address === "" && bds[1].inputs[0].problem === "Logical node XSWI1 is specified for the function, but not implemented in an IED yet."
    && bds[1].outputs[0].problem === "Logical node CILO1 is specified for the function, but not implemented in an IED yet.");
  check("behaviour: a missing logical node", bds[1].inputs[1].problem === "The logical node of QB2_Pos is not in the SCD file.");
  check("behaviour: none in a file without them", E.readBehaviors(parse(fixture("synthetic_unmapped_lnode.scd"))).length === 0 && E.readBehaviors(null).length === 0);
  const addresses = bds[0].inputs.slice(0, 2).map((v, i) => ["Input" + (i + 1), v.address]).concat([["Output1", bds[0].outputs[0].address]]);
  check("behaviour: the addresses pass the signal check", E.checkSignals(scd, addresses).every((r) => r.ok));

  // ------------------------------------------------------------------ the logic and its BehaviorDescription
  const both = bds.filter((b) => b.name !== "BayInterlock").concat([bds[0]]);
  const m = E.matchBehavior(both, logic);
  check("match: by the variable names", m && m.behavior.name === "BayInterlock" && m.inputs.map((v) => v.address).join() === "DEMO1CTRL/XSWI1.Pos.stVal,DEMO1CTRL/XSWI2.Pos.stVal" && m.output.address === "DEMO1CTRL/CILO1.EnaCls.stVal");
  const twin = { ...bds[0], name: "Other" };
  check("match: two fit, the name decides", E.matchBehavior([twin, bds[0]], logic).behavior.name === "BayInterlock");
  check("match: two fit and the name does not decide: none", E.matchBehavior([twin, { ...bds[0], name: "Third" }], logic) === null);
  check("match: a variable the description lacks: none", E.matchBehavior(bds, { ...logic, output: { name: "EnaOpn" } }) === null);

  // the plan, end to end, with the addresses of the SCL file
  const signals = { control: m.inputs.map((v, i) => E.makeSignal({ role: "control", variable: "Input" + (i + 1), address: v.address, source: "scl" })),
    assess: E.makeSignal({ role: "assess", variable: "Output1", address: m.output.address, source: "scl" }), command: null };
  const plan = E.makeTestPlan({ name: "t", formula: logic.formula, signals, testType: "switchgear", method: "every combination", origin: "scl file reference", reference: m.behavior.path + "/" + m.behavior.name }, scd);
  check("plan: made from the SCL addresses", plan.device === "DEMO1" && plan.logic.origin === "scl file reference" && plan.signals.control.every((s) => s.source === "scl") && E.exportStationScout(plan).problems.length === 0);

  // ------------------------------------------------------------------ files saved from S.E.T., when given (never in the repository)
  const dir = process.env.BEHAVIOR_SAMPLES;
  if (dir) {
    const names = fs.readdirSync(dir), xml = names.find((n) => /\.xml$/i.test(n)), scl = names.find((n) => /\.scd$/i.test(n));
    const l = E.readPlc(parse(fs.readFileSync(path.join(dir, xml), "utf8"))), b = E.readBehaviors(parse(fs.readFileSync(path.join(dir, scl), "utf8")));
    const mm = E.matchBehavior(b, l);
    check("S.E.T. files: logic, description and match", l.format === "IEC 61131-10" && b.length > 0 && !!mm, `${l.formula} | ${mm ? mm.behavior.path : "no match"}`);
  }

  console.log(ok ? "ALL OK" : "PROBLEMS FOUND");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
