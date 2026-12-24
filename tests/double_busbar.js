// Checks the double busbar example (examples/double_busbar): the rule, the functions, the application, and the three station files.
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
  const [LOGIC, START, BEFORE, AFTER] = ["double_busbar_logic.xml", "double_busbar_0_start.ssd", "double_busbar_1_specified.ssd", "double_busbar_2_in_IEDs.scd"];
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
  const start = E.readBehaviors(parse(START));
  check("start: the two rules of Q01, none has an address", items(E.readBehaviors(parse(START))).length === 2 && items(start).every((i) => i.state === "addresses" && i.id.startsWith("DEMO/E1/Q01/")));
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
  for (const name of [START, BEFORE, AFTER]) {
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

  // The logic compares each position with 1. The earlier form of the file, kept in tests/fixtures, connected the positions
  // directly to the gates. Both must give the same formula, signals, drawing and plans.
  const direct = E.readPlcAll(E.parse(fs.readFileSync(path.join(__dirname, "fixtures", "double_busbar_logic_direct.xml"), "utf8"), DOMParser));
  // the drawing without the ids of the file: each id is replaced by what it stands for
  const drawing = ({ graph: g }) => { const say = (id) => (id in g.in_ids ? g.in_ids[id] : `${g.blocks[id]}(${g.block_inputs[id].map(([s, neg]) => (neg ? "!" : "") + say(s)).join()})`);
    return JSON.stringify([Object.values(g.in_ids).sort(), Object.keys(g.blocks).map(say).sort(), say(g.out_src)]); };
  const parts = (b) => JSON.stringify([b.program, b.problem, b.logic.program, b.logic.formula, b.logic.inputs, b.logic.output, b.logic.outputs, b.logic.unsupported]);
  check("same formula, inputs and outputs as the direct form", direct.length === 2 && direct.map(parts).join() === blocks.map(parts).join());
  check("same drawing as the direct form", direct.map((b) => drawing(b.logic)).join() === blocks.map((b) => drawing(b.logic)).join());
  const plansOf = (list, smart) => ["Q01", "Q02"].flatMap((bay) => list.map(({ logic: l }) => { const sw = l.program.slice(0, 3), m = E.matchBehavior(after, l, `DEMO/E1/${bay}/Interlocking/${sw}/${l.program}`);
    const signals = { control: m.inputs.map((v, i) => E.makeSignal({ role: "control", variable: `Input${i + 1}`, address: v.address, source: "scl" })), assess: E.makeSignal({ role: "assess", variable: "Output1", address: m.outputs[0].address, source: "scl" }), command: null };
    return E.makeTestPlan({ name: `${bay}_${sw}`, formula: l.formula, signals, testType: "switchgear", method: smart ? "smart reduction" : "every combination" }, parse(AFTER)); }));
  for (const [smart, each, total] of [[false, 129, 516], [true, 9, 36]]) {
    const [was, now] = [direct, blocks].map((list) => plansOf(list, smart)), many = [was, now].map((p) => E.exportStationScoutMany(p));
    check(`same plans as the direct form: ${each} steps, ${total} for all four`, now.every((p, i) => { const [a, b] = [was[i], p].map((x) => E.exportStationScout(x)); return a.text === b.text && b.steps === each && !b.problems.length; })
      && many[0].text === many[1].text && many[1].steps === total && many[1].cases === 4);
  }
  // each position goes to one comparison with 1 and to nothing else, and no two objects of the drawing overlap
  const kid = (e, name) => Array.from(e.childNodes).find((c) => c.localName === name), byName = (e, name) => Array.from(e.getElementsByTagNameNS("*", name));
  for (const unit of byName(parse(LOGIC), "FunctionBlock")) {
    const objects = byName(unit, "FbdObject"), type = (o) => at(o, "xsi:type"), pointOf = (o) => at(byName(o, "ConnectionPointOut")[0], "connectionPointOutId"), reads = (o) => byName(o, "Connection").map((c) => at(c, "refConnectionPointOutId"));
    const sources = new Map(objects.filter((o) => type(o) === "DataSource").map((o) => [pointOf(o), at(o, "identifier")])), eq = objects.filter((o) => at(o, "typeName") === "EQ"), names = byName(byName(unit, "InputVars")[0], "Variable").map((v) => at(v, "name"));
    check(at(unit, "name") + ": every position is compared with 1", eq.map((o) => reads(o).map((r) => sources.get(r)).join("=")).join() === names.map((n) => n + "=1").join()
      && objects.every((o) => eq.includes(o) || reads(o).every((r) => !sources.has(r))));
    const boxes = objects.map((o) => { const p = kid(o, "RelPosition"), s = kid(o, "Size"); return [+at(p, "x"), +at(p, "y"), +at(p, "x") + +at(s, "x"), +at(p, "y") + +at(s, "y")]; });
    check(at(unit, "name") + ": no two objects overlap", boxes.length === 27 && boxes.every((a, i) => a.every(Number.isFinite) && boxes.every((b, k) => k <= i || a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1])), boxes.length);
  }

  // The application: one role, with one content for each feeder. Each names the function of its feeder and all 18 signals of it.
  const x = (root, name) => Array.from(root.getElementsByTagNameNS("http://www.iec.ch/61850/2019/SCL/6-100", name));
  for (const [name, bays] of [[START, ["Q01"]], [BEFORE, ["Q01", "Q02"]], [AFTER, ["Q01", "Q02"]]]) {
    const d = parse(name), functions = new Map(els(d, "Function").map((f) => [at(f, "uuid"), f])), contents = x(d, "FunctionRoleContent");
    const good = x(d, "Application").length === 1 && x(d, "FunctionRole").length === 1 && at(x(d, "FunctionRole")[0], "cardinality") === "1..n" && contents.map((c) => at(c, "roleInst")).join() === bays.map((_, i) => i + 1).join()
      && contents.every((c, i) => {
        const [ref] = x(c, "FunctionRef"), f = functions.get(at(ref, "functionUuid"));
        if (!f || at(f.parentNode, "name") !== bays[i] || at(ref, "function") !== `DEMO/E1/${bays[i]}/Interlocking`) return false;
        const inside = new Map(els(f, "LNode").map((l) => [at(l, "uuid"), `${at(l.parentNode, "name")}/${at(l, "prefix")}${at(l, "lnClass")}${at(l, "lnInst")}`]));
        const data = x(ref, "LNodeDataRef"), used = x(f, "InputVar").concat(x(f, "OutputVar")).map((v) => at(v, "lnodeUuid") + at(v, "doName"));
        return data.every((r) => at(r, "data") === `${inside.get(at(r, "lnodeUuid"))}.${at(r, "doName")}.${at(r, "daName")}`) && data.map((r) => at(r, "lnodeUuid") + at(r, "doName")).sort().join() === used.sort().join();
      });
    check(name + ": the application", good);
  }

  // The start file is the second one without the function of Q02 and without its content in the application.
  const cut = (t) => t.replace(/(<Header [^>]*revision=")\d/, "$1").replace(/ *<eIEC61850-6-100:FunctionRoleContent roleInst="2">[\s\S]*?<\/eIEC61850-6-100:FunctionRoleContent>\n/, "")
    .replace(/(<Bay name="Q02"[\s\S]*?) *<Function [\s\S]*?<\/Function>\n/, "$1");
  check("the start file differs only in the function of Q02", text(START) === cut(text(BEFORE)).replace(/(<Header [^>]*revision=")/, "$11") && text(START) !== text(BEFORE));

  // The third file is the second one with the IEDs added: only iedName, ldInst, the revision and the new parts differ.
  const plain = (t) => t.replace(/ iedName="[^"]*" ldInst="[^"]*"/g, "").replace(/(<Header [^>]*revision=")\d/, "$1").replace(/  <Communication>[\s\S]*<\/IED>\n/, "");
  check("the specified file and the last file differ only in the IEDs", plain(text(BEFORE)) === plain(text(AFTER)) && !/<IED |iedName=/.test(text(BEFORE)));
  const uuids = [...text(AFTER).matchAll(/ uuid="([^"]+)"/g)].map((m) => m[1]);
  check("every uuid is used once", new Set(uuids).size === uuids.length, uuids.length);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "busbar-"));
  execFileSync("python3", [path.join(__dirname, "make_double_busbar.py"), tmp]);
  check("the script makes the same files", [LOGIC, START, BEFORE, AFTER].every((n) => fs.readFileSync(path.join(tmp, n), "utf8") === text(n)));
  fs.rmSync(tmp, { recursive: true });
  console.log(ok ? "ALL OK" : "SOMETHING IS WRONG");
  process.exit(ok ? 0 : 1);
})();
