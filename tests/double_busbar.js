// Checks the double busbar example (examples/double_busbar): the rule, the four functions, and the two SCD files.
//   npm install --no-save @xmldom/xmldom   then   node tests/double_busbar.js
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const { DOMParser } = require("@xmldom/xmldom");
const ROOT = path.dirname(__dirname), DIR = path.join(ROOT, "examples", "double_busbar");
let ok = true;
const check = (name, good, extra = "") => { ok = ok && !!good; console.log(name.padEnd(58), extra, good ? "ok" : "WRONG"); };

(async () => {
  const E = await import("../engine/index.js");
  const text = (n) => fs.readFileSync(path.join(DIR, n), "utf8"), parse = (n) => E.parse(text(n), DOMParser);
  const [LOGIC, BEFORE, AFTER] = ["double_busbar_logic.xml", "double_busbar_1_specified.scd", "double_busbar_2_in_IEDs.scd"];
  const blocks = E.readPlcAll(parse(LOGIC)), before = E.readBehaviors(parse(BEFORE)), after = E.readBehaviors(parse(AFTER));

  // The rule, written here a second time in words of its own: true = open.
  const rule = (bayEarth, barEarth, breaker, other, cBreaker, cQB1, cQB2) =>
    bayEarth && barEarth && ((breaker && other) || (!other && !cBreaker && !cQB1 && !cQB2));
  check("two logic blocks, both can be tested", blocks.length === 2 && blocks.every((b) => b.logic && !b.logic.unsupported.length));
  for (const b of blocks) {
    const rows = E.truthRows(b.logic.formula, 7);
    const good = rows.length === 128 && Array.from({ length: 128 }, (_, k) => k).every((k) => !!rows[k][1] === !!rule(...[6, 5, 4, 3, 2, 1, 0].map((s) => (k >> s) & 1)));
    check(b.logic.program + ": the rule, all 128 combinations", good);
    const sw = b.logic.program.slice(0, 3), [other, earth] = sw === "QB1" ? ["QB2", "QC11"] : ["QB1", "QC21"];
    check(b.logic.program + ": the variables", b.logic.inputs.map((i) => i.name).join() === `QC1_Pos,${earth}_Pos,QA1_Pos,${other}_Pos,BC_QA1_Pos,BC_QB1_Pos,BC_QB2_Pos`
      && b.logic.outputs.map((o) => o.name).join() === `${sw}_EnaOpn,${sw}_EnaCls`);
  }

  const items = (list) => E.functionList(list, blocks).flatMap((v) => v.bays.flatMap((b) => b.items));
  check("before: four functions, none has an address", items(before).length === 4 && items(before).every((i) => i.state === "addresses"));
  check("after: the same four functions, all ready", items(after).length === 4 && items(after).every((i) => i.state === "ready")
    && items(after).map((i) => i.id).join() === items(before).map((i) => i.id).join());
  for (const bay of ["Q01", "Q02"]) for (const sw of ["QB1", "QB2"]) {
    const [other, earth] = sw === "QB1" ? ["QB2", "QC11"] : ["QB1", "QC21"], own = `E1${bay}BCUCTRL/`, coupler = "E1Q09BCUCTRL/";
    const id = `DEMO/E1/${bay}/Interlocking/${sw}/${sw}_Interlocking`, logic = blocks.find((b) => b.logic.program === sw + "_Interlocking").logic;
    const m = E.matchBehavior(after, logic, id);
    const want = [own + "QC1", coupler + earth, own + "QA1", own + other, coupler + "BCQA1", coupler + "BCQB1", coupler + "BCQB2"].map((a) => a + "CSWI1.Pos.stVal");
    check(`${bay} ${sw}: the addresses`, m.inputs.map((i) => i.address).join() === want.join()
      && m.outputs.map((o) => o.address).join() === `${own}${sw}CILO1.EnaOpn.stVal,${own}${sw}CILO1.EnaCls.stVal`);
  }

  // The parts the tool itself does not check: the logical nodes and data sets of the IEDs, and the single line diagram.
  const els = (root, name) => Array.from(root.getElementsByTagNameNS("http://www.iec.ch/61850/2003/SCL", name)), at = (e, n) => e.getAttribute(n) || "";
  const doc = parse(AFTER), nodes = new Map(), objects = new Map(els(doc, "LNodeType").map((t) => [at(t, "id"), els(t, "DO").map((d) => at(d, "name"))]));
  const key = (ied, e, inst) => [ied, at(e, "ldInst"), at(e, "prefix"), at(e, "lnClass"), at(e, inst)].join("|");
  for (const ied of els(doc, "IED")) for (const ld of els(ied, "LDevice")) for (const ln of els(ld, "LN"))
    nodes.set([at(ied, "name"), at(ld, "inst"), at(ln, "prefix"), at(ln, "lnClass"), at(ln, "inst")].join("|"), at(ln, "lnType"));
  const lnodes = els(doc, "LNode");
  check("every LNode names a logical node of an IED", lnodes.length > 0 && lnodes.every((l) => nodes.get(key(at(l, "iedName"), l, "lnInst")) === at(l, "lnType")), lnodes.length);
  const members = els(doc, "IED").flatMap((i) => els(i, "FCDA").map((f) => [nodes.get(key(at(i, "name"), f, "lnInst")), at(f, "doName")]));
  check("every data set member exists", members.length > 0 && members.every(([type, d]) => type && objects.get(type).includes(d)), members.length);
  for (const name of [BEFORE, AFTER]) {
    const d = parse(name), paths = els(d, "ConnectivityNode").map((c) => at(c, "pathName").replace("DEMO/E1/", ""));
    const line = els(d, "Bay").flatMap((b) => els(b, "ConductingEquipment").map((e) => `${at(b, "name")} ${at(e, "name")}: ` + els(e, "Terminal").map((t) => at(t, "connectivityNode").replace("DEMO/E1/", "")).join(" ")));
    const feeder = (q) => [`${q} QB1: BB1/N ${q}/N1`, `${q} QB2: BB2/N ${q}/N1`, `${q} QC1: ${q}/N1 ${q}/grounded`, `${q} QA1: ${q}/N1 ${q}/N2`, `${q} QB9: ${q}/N2 ${q}/N3`, `${q} QC9: ${q}/N3 ${q}/grounded`, `${q} Line: ${q}/N3`];
    const want = [...feeder("Q01"), ...feeder("Q02"), "Q09 QB1: BB1/N Q09/N1", "Q09 QA1: Q09/N1 Q09/N2", "Q09 QB2: Q09/N2 BB2/N", "Q09 QC11: BB1/N Q09/grounded", "Q09 QC21: BB2/N Q09/grounded"];
    check(name + ": the single line", line.join() === want.join() && line.every((l) => l.split(": ")[1].split(" ").every((n) => paths.includes(n))));
  }

  // The numbers of steps the README names: the starting step and one step for each row.
  const steps = blocks.map((b) => [false, true].map((smart) => { const m = E.matchBehavior(after, b.logic, `DEMO/E1/Q01/Interlocking/${b.logic.program.slice(0, 3)}/${b.logic.program}`);
    return E.makeTestPlan({ name: "x", formula: b.logic.formula, signals: E.signalsFromAddresses(m.inputs.map((i) => i.address), m.outputs[0].address, ""), testType: 2, method: smart }, parse(AFTER)).steps.length; }).join());
  check("129 steps, 9 with smart reduction", steps.join(" ") === "129,9 129,9", steps.join(" "));

  // The second file is the first one with the IEDs added: only iedName, ldInst, the revision and the new parts differ.
  const plain = (t) => t.replace(/ iedName="[^"]*" ldInst="[^"]*"/g, "").replace(/(<Header [^>]*revision=")\d/, "$1").replace(/  <Communication>[\s\S]*<\/IED>\n/, "");
  check("the two SCD files differ only in the IEDs", plain(text(BEFORE)) === plain(text(AFTER)) && !/<IED |iedName=/.test(text(BEFORE)));
  const uuids = [...text(AFTER).matchAll(/ uuid="([^"]+)"/g)].map((m) => m[1]);
  check("every uuid is used once", new Set(uuids).size === uuids.length, uuids.length);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "busbar-"));
  execFileSync("python3", [path.join(__dirname, "make_double_busbar.py"), tmp]);
  check("the script makes the same files", [LOGIC, BEFORE, AFTER].every((n) => fs.readFileSync(path.join(tmp, n), "utf8") === text(n)));
  fs.rmSync(tmp, { recursive: true });
  console.log(ok ? "ALL OK" : "SOMETHING IS WRONG");
  process.exit(ok ? 0 : 1);
})();
