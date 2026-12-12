// Checks that engine.js still gives the reference test plans, byte for byte.
// The plans in tests/expected were made by the earlier, Excel based version of the tool.
// Run from the repository root:  npm install --no-save @xmldom/xmldom   then   node tests/check.js
"use strict";
const fs = require("fs"), path = require("path");
globalThis.DOMParser = require("@xmldom/xmldom").DOMParser;
const Engine = require("../web/engine.js");
const ROOT = path.dirname(__dirname), read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const scd = Engine.parse(read("examples", "20240610_NUCBX1.scd"));
let ok = true;
const report = (name, same, extra = "") => { ok = ok && same; console.log(name.padEnd(22), extra, same ? "identical" : "DIFFERENT"); };

for (const c of JSON.parse(read("tests", "cases.json"))) {
  const r = Engine.makePlan(c.formula, c.inputs, c.assess, c.command, c.test_type, scd, c.name);
  const want = read("tests", "expected", c.name + ".json").replace(/\r\n/g, "\n");
  report(c.name, r.text === want && r.problems.length === 0, `inputs=${String(c.inputs.length).padStart(2)} steps=${String(r.steps).padStart(5)}`);
}
const plc = Engine.readPlc(Engine.parse(read("examples", "interlocking_FBD_61131-3.xml")));
report("logic file reader", plc.formula === "(Input1 and (Input2 or (Input3 and Input4 and Input5)) and Input6)" && plc.inputs.length === 6);

const signals = [["Input1", "AA1D1Q05Q1CBSW/XSWI9.Pos.stVal"], ["Input2", "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal"], ["Input3", "AA1D1Q05Q1CBSW/XSWI2.Pos.stVal"],
  ["Input4", "AA1D1Q05Q1CBSW/XSWI2.Poss.stVal"], ["Input5", "AA1D1Q05Q1CBSW/XSWI1.Pos.stVall"], ["Input6", ""], ["Output1", "AA1D1Q01Q1QB1.EnaCls"], ["Send1", "AA1D1Q01Q1QB1/CSWI1.Pos"]];
const wanted = ["Logical node XSWI9 is not in the SCD file.", "", "Same address as Input2.", "Data object Poss is not in logical node XSWI2.",
  "Data attribute stVall is not in data object Pos.", "No address.", "The address needs the form Device/LogicalNode.DataObject.", ""];
report("signal check", JSON.stringify(Engine.checkSignals(scd, signals).map((x) => x.problem)) === JSON.stringify(wanted));
const good = plc.inputs.map((d, i) => ["Input" + (i + 1), d.address]).concat([["Output1", plc.output.address]]);
report("signal check, example", Engine.checkSignals(scd, good).every((x) => x.ok));

// Smart reduction (MC/DC): every input is shown to change the answer on its own, the answers match the full table,
// the result is the same every time, and the example gives the minimum of n + 1 combinations.
function smartOk(formula, n) {
  const rows = Engine.smartRows(formula, n), full = Engine.truthRows(formula, n), key = (c) => c.map(Number).join("");
  const table = new Map(full.map(([c, r]) => [key(c), r])), set = new Map(rows.map((x) => [key(x.combo), x.result]));
  const answersRight = rows.every((x) => table.get(key(x.combo)) === x.result);
  const everyInput = Array.from({ length: n }, (_, i) => rows.some((x) => { const c = x.combo.slice(); c[i] = !c[i]; return set.has(key(c)) && set.get(key(c)) !== x.result; })).every(Boolean);
  return { rows, ok: answersRight && everyInput && JSON.stringify(rows) === JSON.stringify(Engine.smartRows(formula, n)) };
}
const ex = smartOk(plc.formula, 6);
report("smart reduction, example", ex.ok && ex.rows.length === 7, `rows=${ex.rows.length}`);
let allSmart = true;
for (const c of JSON.parse(read("tests", "cases.json"))) {
  let r; try { r = smartOk(c.formula, c.inputs.length); } catch (e) { if (e instanceof Engine.PlanError) continue; throw e; }
  allSmart = allSmart && r.ok && r.rows.length <= 2 * c.inputs.length;
}
report("smart reduction, cases", allSmart);
const sp = Engine.makePlan(plc.formula, plc.inputs.map((d) => d.address), plc.output.address, "AA1D1Q01Q1QB1/CSWI1.Pos", 2, scd, "Interlocking_test", true);
const results = JSON.parse(sp.text).testCases[0].testSteps.map((s) => s.expected.find((x) => "commandResult" in x).commandResult);
report("smart reduction, plan", sp.steps === 8 && sp.problems.length === 0 && results.filter((x) => x === "CAR_POSITION_CHANGED").length === 1 && results.filter((x) => x === "CAR_BLOCKED_BY_INTERLOCKING").length === 1, `steps=${sp.steps}`);

console.log(ok ? "ALL IDENTICAL" : "DIFFERENCES FOUND");
process.exit(ok ? 0 : 1);
