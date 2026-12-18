// Checks the part of the OpenSCD plugin that has no screen (plugin/model.js), and the form of its entry file.
// The screen itself is checked in a browser: see tests/plugin_host.js.
// Run from the repository root:  npm install --no-save @xmldom/xmldom   then   node tests/plugin.js
"use strict";
const fs = require("fs"), path = require("path");
const { DOMParser, XMLSerializer } = require("@xmldom/xmldom");
const ROOT = path.dirname(__dirname), read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const expected = (name) => read("tests", "expected", name + ".json").replace(/\r\n/g, "\n");
let ok = true;
const check = (name, good, extra = "") => { ok = ok && !!good; console.log(name.padEnd(52), extra, good ? "ok" : "WRONG"); };
const refused = (fn) => { try { fn(); } catch (e) { return e && e.name === "PlanError" ? e.message : "other: " + e.message; } return null; };

(async () => {
  const Engine = await import("../engine/index.js"), Model = await import("../plugin/model.js");
  const parse = (text) => Engine.parse(text, DOMParser), xml = (doc) => new XMLSerializer().serializeToString(doc);
  const scdText = read("examples", "20261217_NUCBX1.scd"), scd = parse(scdText), before = xml(scd);
  const logic = () => parse(read("examples", "interlocking_FBD_61131-3.xml"));
  const COMMAND = "AA1D1Q01Q1QB1/CSWI1.Pos";

  // ------------------------------------------------------------------ reading the open document, once for each version
  const reader = Model.makeReader(), first = reader(scd, 1);
  check("document: IEDs and mapped logical nodes", first.open && first.scl && first.ieds.length > 0 && first.nodes.length > 0
    && first.nodes.includes("AA1D1Q01Q1QB1/CSWI1") && first.nodes.join() === first.nodes.slice().sort().join(), `nodes=${first.nodes.length}`);
  check("document: read once for each version", reader(scd, 1) === first);
  // a host can swap the content and keep the object: only the version tells
  const live = parse(scdText), liveReader = Model.makeReader(), full = liveReader(live, "a");
  const other = parse(read("tests", "fixtures", "synthetic_unmapped_lnode.scd"));
  while (live.documentElement.firstChild) live.documentElement.removeChild(live.documentElement.firstChild);
  for (let c = other.documentElement.firstChild; c; c = c.nextSibling) live.documentElement.appendChild(live.importNode(c, true));
  const stale = liveReader(live, "a"), fresh = liveReader(live, "b");
  check("document: same version, same read", stale === full);
  check("document: new version, read again", fresh !== full && fresh.nodes.join() === Model.readDocument(other).nodes.join() && fresh.nodes.join() !== full.nodes.join());
  check("document: another object, read again", reader(parse(scdText), 1) !== first);
  check("document: unmapped logical node left out", !Model.readDocument(other).nodes.some((n) => n.startsWith("None")));
  for (const f of ["synthetic_prefixed_root.scd", "synthetic_xsi_first.scd"]) {
    check("document: " + f, Model.readDocument(parse(read("tests", "fixtures", f))).nodes.length > 0);
  }
  const none = Model.readDocument(null), notScl = Model.readDocument(logic());
  check("document: none open", !none.open && !none.scl && none.nodes.length === 0);
  check("document: not an SCL file", notScl.open && !notScl.scl && notScl.nodes.length === 0);

  // ------------------------------------------------------------------ picking an address
  const objects = Model.objectChoices(first, "AA1D1Q01Q1QB1/CSWI1"), attributes = Model.attributeChoices(first, "AA1D1Q01Q1QB1/CSWI1", "Pos");
  check("pick: data objects and attributes", objects.includes("Pos") && attributes.includes("stVal"), `objects=${objects.length} attributes=${attributes.length}`);
  check("pick: unknown node gives nothing", Model.objectChoices(first, "X/Y1").length === 0 && Model.attributeChoices(first, "X/Y1", "Pos").length === 0);
  check("pick: address", Model.pickedAddress("A/B1", "Pos", "stVal") === "A/B1.Pos.stVal" && Model.pickedAddress("A/B1", "Pos", "") === "A/B1.Pos" && Model.pickedAddress("A/B1", "", "") === "");
  const everyPick = first.nodes.every((n) => Model.objectChoices(first, n).every((o) => Engine.checkSignals(scd, [["Output1", Model.pickedAddress(n, o, Model.attributeChoices(first, n, o)[0] || "")]])[0].ok));
  check("pick: every pick passes the signal check", everyPick);

  // ------------------------------------------------------------------ the state: logic origin and address sources
  const empty = Model.newState();
  check("state: starts drawn, no address, no source", empty.origin === "drawn" && empty.control.length === 2 && empty.control.every((s) => s.address === "" && s.source === null) && empty.assess.source === null);
  const fromFile = Model.loadLogic(empty, logic(), "interlocking_FBD_61131-3.xml");
  check("state: logic file", fromFile.origin === "plcopen file" && fromFile.reference === "interlocking_FBD_61131-3.xml" && fromFile.control.length === 6
    && fromFile.formula === "(Input1 and (Input2 or (Input3 and Input4 and Input5)) and Input6)" && fromFile.names.every(Boolean));
  check("state: addresses of the file have the source codesys", fromFile.control.every((s) => s.address && s.source === "codesys") && fromFile.assess.source === "codesys");
  check("state: the given state is not changed", empty.control.length === 2 && empty.origin === "drawn");
  const typedOne = Model.setAddress(fromFile, "in1", " X1/CSWI1.Pos.stVal ");
  check("state: a typed address is manual, the rest stay", typedOne.control[1].source === "manual" && typedOne.control[1].address === " X1/CSWI1.Pos.stVal "
    && typedOne.control[0].source === "codesys" && typedOne.origin === "plcopen file" && fromFile.control[1].source === "codesys");
  const withCommand = Model.setAddress(fromFile, "cmd", COMMAND);
  check("state: command is manual", withCommand.command.source === "manual" && Model.planSignals(withCommand).command.address === COMMAND);
  check("state: no command in a single point test", Model.planSignals(Model.setTestType(withCommand, "single point")).command === null && Model.planSignals(fromFile).command === null);
  check("state: spaces around an address are cut for the plan", Model.planSignals(typedOne).control[1].address === "X1/CSWI1.Pos.stVal" && Model.planSignals(typedOne).control[1].source === "manual");
  const cleared = Model.setAddress(fromFile, "in0", "");
  check("state: an emptied address has no source", cleared.control[0].source === null && Model.planSignals(cleared).control[0].source === null);
  const typed = Model.setFormula(withCommand, "Input1 and not Input2 or Input3");
  check("state: a typed formula is drawn", typed.origin === "drawn" && typed.reference === null && typed.control.length === 3 && typed.names.join("") === "" && typed.command.address === COMMAND);
  check("state: inputs kept while the formula is typed", Model.setFormula(typed, "Input1 or Input4").control[3].address === fromFile.control[3].address
    && Model.setFormula(Model.setFormula(typed, "Input1"), "Input1 or Input2").control[1].address === fromFile.control[1].address);
  check("state: input count", Model.inputCount("Input1 and Input10") === 10 && Model.inputCount("Input11") === 0 && Model.inputCount("a or b") === 0);
  check("state: unknown test type or method", (() => { try { Model.setTestType(empty, "x"); } catch (e) { try { Model.setMethod(empty, "x"); } catch (f) { return e instanceof TypeError && f instanceof TypeError; } } return false; })());
  const badBlock = read("examples", "interlocking_FBD_61131-3.xml").replace('typeName="AND"', 'typeName="TON"');
  check("state: block not supported", (refused(() => Model.loadLogic(empty, parse(badBlock), "x.xml")) || "").includes("TON"));

  // ------------------------------------------------------------------ the signal check
  const good = Model.checkState(withCommand, scd, first);
  check("check: example", good.ok && good.device === "AA1D1Q01Q1" && good.results.length === 8 && good.results.map((r) => r.key).join() === "in0,in1,in2,in3,in4,in5,out,cmd");
  const wrong = Model.checkState(Model.setAddress(withCommand, "in2", "AA1D1Q05Q1CBSW/XSWI2.Poss.stVal"), scd, first);
  check("check: a problem is named", !wrong.ok && wrong.results[2].problem === "Data object Poss is not in logical node XSWI2." && wrong.results[0].ok);
  const noDoc = Model.checkState(withCommand, null, none);
  check("check: no document, form only", !noDoc.ok && noDoc.device === null && noDoc.results.every((r) => r.ok));
  check("check: not an SCL file, form only", !Model.checkState(withCommand, logic(), notScl).ok && Model.checkState(withCommand, logic(), notScl).results.every((r) => r.ok));

  // one read serves every check: the document is not touched again, and the answers are those of the engine's own check
  const poison = new Proxy({}, { get() { throw new Error("the document was read again"); } });
  const again = Model.checkState(withCommand, poison, first);
  check("check: works from the one read of the document", JSON.stringify(again) === JSON.stringify(good) && Model.generate(withCommand, poison, first).steps === 65);
  const list = [["Input1", "AA1D1Q05Q1CBSW/XSWI2.Poss.stVal"], ["Input2", "AA1D1Q05Q1CBSW/XSWI1.Pos.stVal"], ["Input3", "AA1D1Q05Q1CBSW/XSWI1.Pos.stVal"], ["Output1", "X/Y1.Pos"], ["Send1", ""], ["Input4", "bad"]];
  check("engine: checkSignalsIn gives the answers of checkSignals", JSON.stringify(Engine.checkSignalsIn(Engine.readSignalModel(scd), list)) === JSON.stringify(Engine.checkSignals(scd, list))
    && JSON.stringify(Engine.checkSignalsIn(null, list)) === JSON.stringify(Engine.checkSignals(null, list)) && Engine.checkSignals(scd, list).some((r) => !r.ok));

  // ------------------------------------------------------------------ the plan and the file
  const named = (state, name) => Model.setName(state, name), smart = (state) => Model.setMethod(state, "smart reduction");
  const every = Model.generate(named(withCommand, "example_from_file"), scd, first);
  check("plan: every combination, switchgear", every.text === expected("example_from_file") && every.steps === 65 && every.problems.length === 0 && every.fileName === "example_from_file.json", `steps=${every.steps}`);
  check("plan: smart reduction, switchgear", Model.generate(smart(withCommand), scd, first).text === expected("example_smart_switchgear"));
  const single = Model.setTestType(withCommand, "single point");
  check("plan: smart reduction, single point", Model.generate(smart(single), scd, first).text === expected("example_smart_single_point"));
  check("plan: every combination, single point", Model.generate(single, scd, first).text === expected("example_every_single_point"));
  const site = Engine.makePlan(fromFile.formula, fromFile.control.map((s) => s.address), fromFile.assess.address, COMMAND, 2, scd, "Interlocking_test", false);
  check("plan: same file as the short way of the engine", Model.generate(withCommand, scd, first).text === site.text);
  check("plan: Windows line ends on request", Model.generate(withCommand, scd, first, { windows: true }).text === site.text.replace(/\n/g, "\r\n"));
  const plan = Model.generate(Model.setAddress(withCommand, "in1", fromFile.control[1].address), scd, first).plan;
  check("plan: logic origin and file name", plan.logic.origin === "plcopen file" && plan.logic.reference === "interlocking_FBD_61131-3.xml" && plan.device === "AA1D1Q01Q1");
  check("plan: source of every address", plan.signals.control.map((s) => s.source).join() === "codesys,manual,codesys,codesys,codesys,codesys" && plan.signals.assess.source === "codesys" && plan.signals.command.source === "manual");
  let hand = Model.setFormula(Model.newState(), fromFile.formula);
  fromFile.control.forEach((s, i) => { hand = Model.setAddress(hand, "in" + i, s.address); });
  hand = Model.setAddress(Model.setAddress(hand, "out", fromFile.assess.address), "cmd", COMMAND);
  const handPlan = Model.generate(hand, scd, first);
  check("plan: typed formula and typed addresses", handPlan.text === site.text && handPlan.plan.logic.origin === "drawn" && handPlan.plan.logic.reference === null
    && handPlan.plan.signals.control.every((s) => s.source === "manual") && handPlan.plan.signals.assess.source === "manual");
  check("plan: can be written and read back", JSON.stringify(JSON.parse(JSON.stringify(plan))) === JSON.stringify(plan));

  // ------------------------------------------------------------------ refusals, each with a message for the user
  check("refused: no document", (refused(() => Model.generate(withCommand, null, none)) || "").startsWith("No document is open."));
  check("refused: not an SCL file", refused(() => Model.generate(withCommand, logic(), notScl)) === "The open document is not an SCL file.");
  check("refused: no formula", (refused(() => Model.generate(Model.newState(), scd, first)) || "").startsWith("The formula is not complete."));
  check("refused: name", (refused(() => Model.generate(named(withCommand, "a/b"), scd, first)) || "").startsWith("Give the test plan a name") && (refused(() => Model.generate(named(withCommand, " "), scd, first)) || "").startsWith("Give the test plan a name"));
  check("refused: signal problem", refused(() => Model.generate(Model.setAddress(withCommand, "in0", ""), scd, first)) === "Correct the problems in the signal list first.");
  check("refused: no device", refused(() => Model.generate(withCommand, other, Model.readDocument(other))) !== null);
  check("refused: unused input", (refused(() => Model.generate(Model.setFormula(withCommand, "Input1 or Input3"), scd, first)) || "").includes("does not use Input2"));

  // ------------------------------------------------------------------ the BehaviorDescription of the open document
  const bscd = parse(read("tests", "fixtures", "synthetic_behavior.scd")), bread = Model.readDocument(bscd);
  const setLogic = () => parse(read("tests", "fixtures", "synthetic_logic_61131_10.xml"));
  check("document: BehaviorDescriptions read with the document", bread.behaviors.length === 2 && Model.readDocument(null).behaviors.length === 0);
  const fromScl = Model.loadLogic(Model.newState(), setLogic(), "BayInterlock.xml", bread);
  check("scl: addresses from the open document, source scl", fromScl.bd && fromScl.bd.name === "BayInterlock" && fromScl.origin === "scl file reference"
    && fromScl.control.map((x) => x.address + ":" + x.source).join() === "DEMO1CTRL/XSWI1.Pos.stVal:scl,DEMO1CTRL/XSWI2.Pos.stVal:scl" && fromScl.assess.source === "scl");
  const sclPlan = Model.generate(fromScl, bscd, bread);
  check("scl: plan made, sources and origin kept", sclPlan.plan.device === "DEMO1" && sclPlan.plan.logic.origin === "scl file reference" && sclPlan.plan.signals.control.every((x) => x.source === "scl") && sclPlan.steps === 5);
  // the function list of the open document, and the choice of a function
  {
    const items = Model.functionItems(bread, Engine.readPlcAll(setLogic())).flatMap((g) => g.bays.flatMap((b) => b.items));
    check("functions: both functions of the document, the block that fits the implemented one", items.length === 2 && items[0].block === "BayInterlock" && items[0].state === "ready" && Model.functionItems(Model.readDocument(null), []).length === 0, JSON.stringify(items));
    const one = Model.chooseFunction(Model.setTestType(Model.newState(), "single point"), "S1/V1/B1/Interlocking/BayInterlock", bread);
    check("functions: a function chosen with no logic block takes its signals, keeps the test type", one.bd && one.bd.key === "S1/V1/B1/Interlocking/BayInterlock" && one.control.length === 3
      && one.control[0].address === "DEMO1CTRL/XSWI1.Pos.stVal" && one.formula === "" && one.testType === "single point" && !one.free);
    const fresh = Model.chooseFunction(fromScl, "", bread);
    check("functions: new logic binds nothing, the addresses are typed", fresh.free && !fresh.bd && !fresh.logic && fresh.control.every((x) => x.address === "") && fresh.formula === "");
    const typed = Model.applyScl(Model.setFormula(fresh, "Input1 and Input2"), bread);
    check("functions: new logic stays unbound while the formula is typed", typed.free && !typed.bd && !typed.bind && typed.choices.length === 0, JSON.stringify(typed.bd));
    const picked = Model.loadLogic(fresh, setLogic(), "BayInterlock.xml", bread, null, "S1/V1/B1/Interlocking/BayInterlock");
    check("functions: a logic file ends new logic, and keeps the function chosen", !picked.free && picked.bd && picked.bd.key === "S1/V1/B1/Interlocking/BayInterlock" && picked.pick === "S1/V1/B1/Interlocking/BayInterlock");
    check("functions: choosing a BehaviorDescription ends new logic", !Model.chooseBehavior(typed, "S1/V1/B1/Interlocking/BayInterlock", bread).free);
  }
  // the command suggested from the SCD file: the CSWI of the switch whose interlocking node gives Output1
  {
    const withCswi = (lns) => parse(read("tests", "fixtures", "synthetic_behavior.scd").replace('<LN lnClass="CILO" inst="1" lnType="CILO_T"/>', '<LN lnClass="CILO" inst="1" lnType="CILO_T"/>' + lns));
    const one = Engine.commandNodes(withCswi('<LN lnClass="CSWI" inst="4" lnType="CSWI_T"/>'));
    check("command: the one CSWI of the logical device is suggested", Engine.suggestCommand(one, "DEMO1CTRL/CILO1.EnaCls.stVal") === "DEMO1CTRL/CSWI4.Pos");
    const two = Engine.commandNodes(withCswi('<LN lnClass="CSWI" inst="2" lnType="CSWI_T"/><LN lnClass="CSWI" inst="1" lnType="CSWI_T"/>'));
    check("command: of several, the one with the instance of the CILO", Engine.suggestCommand(two, "DEMO1CTRL/CILO1.EnaCls.stVal") === "DEMO1CTRL/CSWI1.Pos");
    check("command: of several with no match, none", Engine.suggestCommand(two, "DEMO1CTRL/CILO3.EnaCls.stVal") === null);
    const pre = Engine.commandNodes(withCswi('<LN prefix="QB1" lnClass="CSWI" inst="1" lnType="CSWI_T"/><LN prefix="QB2" lnClass="CSWI" inst="1" lnType="CSWI_T"/>'));
    check("command: the prefix counts", Engine.suggestCommand(pre, "DEMO1CTRL/QB2CILO1.EnaOpn.stVal") === "DEMO1CTRL/QB2CSWI1.Pos");
    check("command: none for an output that is not an interlocking node, or another device", Engine.suggestCommand(one, "DEMO1CTRL/GGIO1.Ind1.stVal") === null
      && Engine.suggestCommand(one, "DEMO2CTRL/CILO1.EnaCls.stVal") === null && Engine.suggestCommand(one, "") === null);
    const cread = Model.readDocument(withCswi('<LN lnClass="CSWI" inst="1" lnType="CSWI_T"/>'));
    const bound = Model.loadLogic(Model.newState(), setLogic(), "BayInterlock.xml", cread);
    check("command: the model suggests it, marked as from the document", bound.command.address === "DEMO1CTRL/CSWI1.Pos" && bound.command.source === "scl" && Model.planSignals(bound).command.address === "DEMO1CTRL/CSWI1.Pos");
    const own = Model.applyScl(Model.setAddress(bound, "cmd", "DEMO1CTRL/CSWI9.Pos"), cread);
    check("command: a command the user typed stays", own.command.address === "DEMO1CTRL/CSWI9.Pos" && own.command.source === "manual");
    const single = Model.applyScl(Model.setTestType(Model.loadLogic(Model.newState(), setLogic(), "BayInterlock.xml", Model.readDocument(null)), "single point"), cread);
    check("command: none suggested for a single point test", single.command.address === "");
    const edited = Model.applyScl(Model.setFormula(bound, "Input1 or Input2"), cread);
    check("command: the suggestion stays a suggestion when the formula changes", edited.command.address === "DEMO1CTRL/CSWI1.Pos" && edited.command.source === "scl");
    const off = Model.applyScl(Model.setAddress(bound, "cmd", ""), cread);
    check("command: an empty command typed by the user stays empty", off.command.address === "" && off.commandOff && Model.planSignals(off).command === null);
    check("command: a new function may suggest again", Model.chooseFunction(off, "S1/V1/B1/Interlocking/BayInterlock", cread).command.address === "DEMO1CTRL/CSWI1.Pos");
    check("command: with no document the suggestion goes", Model.suggestCommand(bound, Model.readDocument(null)).command.address === "");
    const pfx = Engine.commandNodes(withCswi('<LN prefix="QA1" lnClass="CSWI" inst="1" lnType="CSWI_T"/>'));
    check("command: a single CSWI with another prefix is not suggested", Engine.suggestCommand(pfx, "DEMO1CTRL/QB1CILO1.EnaCls.stVal") === null);
    const clash = new Map([["AA1D1Q01", [{ prefix: "", inst: "1", ied: "AA1", ld: "D1Q01" }, { prefix: "", inst: "1", ied: "AA1D1", ld: "Q01" }]]]);
    check("command: a device part of two logical devices gives none", Engine.suggestCommand(clash, "AA1D1Q01/CILO1.EnaCls.stVal") === null);
    const gone = Model.applyScl(Model.setAddress(bound, "out", "DEMO1CTRL/XSWI1.Pos.stVal"), cread);
    check("command: the suggestion goes when Output1 is no interlocking node", gone.command.address === "" && gone.command.source !== "scl");
  }
  // ------------------------------------------------------------------ one plan file for many functions
  {
    const B1 = "S1/V1/B1/Interlocking/BayInterlock", PEND = "S1/V1/B2/Pending/PendingInterlock";
    const fx = read("tests", "fixtures", "synthetic_behavior.scd");
    // a CSWI next to the CILO, with its LNode, so the command is suggested and found
    const withCmd = (t) => t.replace('<LN lnClass="CILO" inst="1" lnType="CILO_T"/>', '<LN lnClass="CILO" inst="1" lnType="CILO_T"/><LN lnClass="CSWI" inst="1" lnType="CSWI_T"/>')
      .replace('<LNode iedName="DEMO1" ldInst="CTRL" lnClass="CILO" lnInst="1"/>', '<LNode iedName="DEMO1" ldInst="CTRL" lnClass="CILO" lnInst="1"/><LNode iedName="DEMO1" ldInst="CTRL" lnClass="CSWI" lnInst="1"/>')
      .replace('<LNodeType id="CILO_T"', '<LNodeType id="CSWI_T" lnClass="CSWI"><DO name="Pos" type="DPC_T"/></LNodeType><LNodeType id="CILO_T"');
    const many = (text, ids, opts) => { const d = parse(text); return Model.generateMany(d, Model.readDocument(d), setLogic(), "BayInterlock.xml", ids, opts); };
    const single = (text, testType) => { const d = parse(text), r = Model.readDocument(d);
      return Model.generate(Model.applyScl(Model.setName(Model.setTestType(Model.loadLogic(Model.newState(), setLogic(), "BayInterlock.xml", r, null, B1), testType), "BayInterlock"), r), d, r); };
    for (const testType of ["switchgear", "single point"]) {
      const g = many(withCmd(fx), [B1, PEND], { testType, name: "Functions" }), one = single(withCmd(fx), testType);
      const caseOf = (t) => JSON.parse(t).testCases;
      check(`many: ${testType}, made, left out with its reason, the test case equal to the single plan`, g.fileName === "Functions.json" && g.made.join() === "BayInterlock"
        && g.skipped.length === 1 && g.skipped[0].why === "No logic block of the logic file fits it." && !g.problems.length
        && JSON.stringify(caseOf(g.text)) === JSON.stringify(caseOf(one.text)) && (testType === "single point" || caseOf(g.text)[0].signalGroups[2].signalRefs[0] === "DEMO1CTRL/CSWI1.Pos"), JSON.stringify(g.skipped));
    }
    // names: the same function in two bays, twice in one bay, characters made safe
    const twoBays = fx.replace(/(<Bay name="B1">[\s\S]*?<\/Bay>)/, (b) => b + b.replace('name="B1"', 'name="B3"').replace(/uuid="([^"]+)"/g, 'uuid="$1-b3"').replace(/lnodeUuid="([^"]+)"/g, 'lnodeUuid="$1-b3"'));
    const tb = many(twoBays, [B1, "S1/V1/B3/Interlocking/BayInterlock"]);
    check("many: the same function in two bays gets the bay in front", tb.made.join() === "B1_BayInterlock,B3_BayInterlock", tb.made.join() + JSON.stringify(tb.skipped));
    const sameBay = fx.replace(/(<Function name="Interlocking">[\s\S]*?<\/Function>)/, (f) => f + f.replace(/uuid="([^"]+)"/g, 'uuid="$1-2"').replace(/lnodeUuid="([^"]+)"/g, 'lnodeUuid="$1-2"'));
    const sids = Model.readDocument(parse(sameBay)).behaviors.filter((b) => b.name === "BayInterlock").map((b) => b.id), sb = many(sameBay, sids);
    check("many: the same name twice in one bay still gives a file, with a number", sids.length === 2 && sb.made.join() === "V1_B1_BayInterlock,V1_B1_BayInterlock_2", sids.join() + " " + sb.made.join() + JSON.stringify(sb.skipped));
    check("many: an id given twice is planned once", many(twoBays, [B1, B1]).made.join() === "BayInterlock");
    const colon = many(fx.replace(/name="BayInterlock"/, 'name="Bay:Interlock"'), ["S1/V1/B1/Interlocking/Bay:Interlock"]);
    check("many: characters a file name cannot hold are replaced", colon.made.join() === "Bay_Interlock", colon.made.join() + JSON.stringify(colon.skipped));
    // a suggested command the document does not hold: left out with a note, the function is still planned
    const noLNode = withCmd(fx).replace('<LNode iedName="DEMO1" ldInst="CTRL" lnClass="CSWI" lnInst="1"/>', "");
    const nl = many(noLNode, [B1]);
    check("many: a suggested command not in the document is left out, with a note", nl.made.join() === "BayInterlock" && nl.notes.length === 1 && /no command/.test(nl.notes[0])
      && JSON.parse(nl.text).testCases[0].signalGroups[2].signalRefs.length === 0, JSON.stringify(nl.notes) + JSON.stringify(nl.skipped));
    // nothing to plan, or nothing chosen
    const none = (list) => { try { many(fx, list); return ""; } catch (e) { return e instanceof Engine.PlanError ? e.message : "other " + e.message; } };
    check("many: nothing that can be planned, or nothing chosen, is refused with a reason", none([PEND]).startsWith("None of the chosen functions can be planned.") && none([PEND]).includes("No logic block")
      && none([]).startsWith("None of the chosen functions can be planned.") && none(["no such id"]).startsWith("None of the chosen"));
    // the export of many plans
    const plan = single(withCmd(fx), "switchgear").plan, renamed = (n) => ({ ...plan, name: n });
    const exp = Engine.exportStationScoutMany([renamed("A"), renamed("B")]);
    const refusedMany = (list) => { try { Engine.exportStationScoutMany(list); return ""; } catch (e) { return e.message; } };
    check("export of many: cases and steps summed, empty and same names refused", JSON.parse(exp.text).testCases.length === 2 && exp.steps === 2 * plan.steps.length && !exp.problems.length
      && refusedMany([]).startsWith("Choose at least one") && refusedMany([renamed("A"), renamed("a")]).includes("Two test cases are named"));
  }
  const without = Model.loadLogic(Model.newState(), setLogic(), "BayInterlock.xml", Model.readDocument(null));
  check("scl: no document, no address yet", !without.bd && without.control.every((x) => x.address === "") && without.origin === "plcopen file");
  check("scl: the document arrives later", Model.applyScl(without, bread).control[1].address === "DEMO1CTRL/XSWI2.Pos.stVal");
  const typedFirst = Model.setAddress(without, "in1", "DEMO1CTRL/XSWI1.Loc.stVal");
  const both = Model.applyScl(typedFirst, bread);
  check("scl: a typed address stays, the other is offered", both.control[1].address === "DEMO1CTRL/XSWI1.Loc.stVal" && both.control[1].source === "manual"
    && both.control[1].candidate && both.control[1].candidate.address === "DEMO1CTRL/XSWI2.Pos.stVal" && Engine.disagrees(both.control[1]));
  const taken = Model.useCandidate(both, "in1");
  check("scl: the offered address can be taken", taken.control[1].address === "DEMO1CTRL/XSWI2.Pos.stVal" && taken.control[1].source === "scl" && !taken.control[1].candidate);
  {
    // EnaOpn and EnaCls written by one result: both outputs bound, checked and assessed in every step
    const twoScd = read("tests", "fixtures", "synthetic_behavior.scd").replace('<e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaCls" daName="stVal" dataName="CILO1.EnaCls.stVal"/>',
      '<e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaCls" daName="stVal" dataName="CILO1.EnaCls.stVal"/><e6:OutputVar varName="EnaOpn" lnodeUuid="u-cilo1" doName="EnaOpn" daName="stVal" dataName="CILO1.EnaOpn.stVal"/>');
    const twoLogic = read("tests", "fixtures", "synthetic_logic_61131_10.xml").replace('<Variable name="EnaCls">', '<Variable name="EnaOpn"><Type><TypeName>BOOL</TypeName></Type></Variable><Variable name="EnaCls">')
      .replace("</Network>", '<FbdObject identifier="EnaOpn" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject></Network>');
    const tdoc = parse(twoScd), tread = Model.readDocument(tdoc), st = Model.loadLogic(Model.newState(), parse(twoLogic), "Two.xml", tread);
    check("two outputs: the second is bound from the document", st.more.length === 1 && st.more[0].variable === "Output2" && st.more[0].address === "DEMO1CTRL/CILO1.EnaOpn.stVal" && st.more[0].source === "scl" && st.bd.outs.join() === "EnaCls,EnaOpn");
    check("two outputs: the check lists Output2", Model.checkState(st, tdoc, tread).results.some((r) => r.key === "o2" && r.ok));
    const g2 = Model.generate(st, tdoc, tread), f2 = JSON.parse(g2.text).testCases[0];
    check("two outputs: the file assesses both in every step", f2.signalGroups[1].signalRefs.join() === "DEMO1CTRL/CILO1.EnaCls.stVal,DEMO1CTRL/CILO1.EnaOpn.stVal" && !g2.problems.length
      && f2.testSteps.every((t) => t.expected.filter((x) => /CILO1/.test(x.signalRef)).length === 2));
    const typed = Model.applyScl(Model.setFormula(st, "Input1 or Input2"), tread);
    check("two outputs: a typed formula keeps both outputs, bound by name", typed.more.length === 1 && typed.more[0].address === "DEMO1CTRL/CILO1.EnaOpn.stVal");
    check("two outputs: a key for Output2 is set and read", Model.signalAt(Model.setAddress(st, "o2", "X/Y.Z"), "o2").address === "X/Y.Z" && Model.signalKeys(st).join() === "in0,in1,out,o2,cmd");
  }
  const pending = parse(read("tests", "fixtures", "synthetic_logic_61131_10.xml").replace(/BayInterlock/g, "PendingInterlock"));
  const spec = Model.loadLogic(Model.newState(), pending, "PendingInterlock.xml", bread);
  check("scl: not implemented yet, the reason is kept", spec.bd && spec.bd.name === "PendingInterlock" && spec.control[0].address === ""
    && spec.notes.in0 === "Logical node XSWI1 is specified for the function, but not implemented in an IED yet." && spec.notes.out.startsWith("Logical node CILO1"));
  const gone = Model.applyScl(fromScl, Model.readDocument(parse(read("tests", "fixtures", "synthetic_unmapped_lnode.scd"))));
  check("scl: the description is gone, its addresses go too", !gone.bd && gone.control.every((x) => x.address === "") && gone.origin === "plcopen file");
  check("scl: a typed formula clears the offered address", !Model.setFormula(both, "Input1 or Input2").control[1].candidate);
  const twoText = read("tests", "fixtures", "synthetic_behavior.scd").replace('<Bay name="B2">', '<Bay name="B3"><Function name="Interlocking"><Private type="eIEC61850-6-100"><e6:BehaviorDescription name="BayInterlock" format="IEC 61131"><e6:InputVar varName="QB1_Pos" lnodeUuid="u-xswi2" doName="Pos" daName="stVal"/><e6:InputVar varName="QB2_Pos" lnodeUuid="u-xswi1" doName="Pos" daName="stVal"/><e6:OutputVar varName="EnaCls" lnodeUuid="u-cilo1" doName="EnaOpn" daName="stVal"/></e6:BehaviorDescription></Private></Function></Bay><Bay name="B2">');
  const tread = Model.readDocument(parse(twoText)), open2 = Model.loadLogic(Model.newState(), setLogic(), "BayInterlock.xml", tread);
  check("scl: two bays fit, none is guessed, both are offered", !open2.bd && open2.choices.join() === "S1/V1/B1/Interlocking/BayInterlock,S1/V1/B3/Interlocking/BayInterlock" && open2.control.every((x) => x.address === ""));
  const chosen = Model.chooseBehavior(open2, "S1/V1/B3/Interlocking/BayInterlock", tread);
  check("scl: the chosen one gives the addresses", chosen.bd.path === "S1/V1/B3/Interlocking" && chosen.control[0].address === "DEMO1CTRL/XSWI2.Pos.stVal" && chosen.assess.address === "DEMO1CTRL/CILO1.EnaOpn.stVal" && chosen.choices.length === 2);
  const switched = Model.chooseBehavior(chosen, "S1/V1/B1/Interlocking/BayInterlock", tread);
  check("scl: another choice replaces the addresses from the document", switched.control[0].address === "DEMO1CTRL/XSWI1.Pos.stVal" && switched.assess.address === "DEMO1CTRL/CILO1.EnaCls.stVal");
  {
    // no logic file: a typed formula of three inputs takes the only BehaviorDescription with three inputs and one output
    const typed = Model.applyScl(Model.setFormula(Model.newState(), "(Input1 and Input2) or Input3"), bread);
    check("scl, no logic file: the formula's shape takes the BehaviorDescription", typed.bd && typed.bd.name === "BayInterlock" && typed.control[0].address === "DEMO1CTRL/XSWI1.Pos.stVal" && typed.control[0].source === "scl" && typed.assess.address === "DEMO1CTRL/CILO1.EnaCls.stVal");
  }
  {
    // a typed formula ends the link to the logic file, but the function stays: its variable names give the addresses
    const typed2 = Model.applyScl(Model.setFormula(fromScl, "Input1 or Input2"), bread);
    check("scl: a typed formula ends the link to the logic file, the function stays", !Model.setFormula(fromScl, "Input1 or Input2").logic && typed2.bd && typed2.bd.name === "BayInterlock"
      && typed2.control.map((s) => s.address).join() === fromScl.control.map((s) => s.address).join() && typed2.control.every((s) => s.source === "scl"));
    const three = Model.applyScl(Model.setFormula(fromScl, "Input1 or Input2 or Input3"), bread);
    check("scl: another number of inputs waits, it never takes another function", !three.bd && three.need === 2);
    // while it waits, the ones that fit the formula now are offered, even a single one, and choosing one takes it
    const b3 = Model.applyScl(Model.setFormula(Model.newState(), "(Input1 and Input2) or Input3"), bread), two = Model.applyScl(Model.setFormula(b3, "Input1 and Input2"), bread);
    check("scl: while it waits, the one that fits is offered", !two.bd && two.need === 3 && two.choices.join() === "S1/V1/B2/Pending/PendingInterlock");
    const taken = Model.chooseBehavior(two, "S1/V1/B2/Pending/PendingInterlock", bread);
    check("scl: choosing it takes it, the wait ends", taken.bd && taken.bd.name === "PendingInterlock" && taken.need === 0);
  }

  // ------------------------------------------------------------------ the document is only read
  check("document: not changed by any of this", xml(scd) === before);

  // ------------------------------------------------------------------ the entry file
  const entry = read("plugin", "index.js") + read("plugin", "compact.js"), model = read("plugin", "model.js"), noComments = (t) => t.replace(/^\s*\/\/.*$/gm, "");
  check("entry: never defines an element itself", !/customElements/.test(noComments(entry)) && !/customElements/.test(noComments(model)));
  check("entry: sends no event and writes nothing to the document", !/dispatchEvent|CustomEvent|setAttribute|removeChild|appendChild\(|createElementNS/.test(noComments(model))
    && !/dispatchEvent|CustomEvent/.test(noComments(entry)));
  const imports = (t) => Array.from(noComments(t).matchAll(/^\s*(?:import|export)\s[^;'"]*?from\s*["']([^"']+)["']|\bimport\s*\(\s*["'`]([^"'`]+)["'`]/gm), (m) => m[1] || m[2]);
  check("entry: imports only its own files and the engine", imports(entry).concat(imports(model)).every((p) => /^\.\.?\//.test(p)) && imports(entry).includes("../engine/index.js"));
  // the class itself, loaded with a stand-in for the browser's element class: the default export, and no element defined
  let defined = 0;
  globalThis.HTMLElement = class {}; globalThis.customElements = { define() { defined++; }, get() { return undefined; } };
  const Plugin = (await import("../plugin/index.js")).default;
  const props = Object.getOwnPropertyNames(Plugin.prototype);
  check("entry: default export is the element class", typeof Plugin === "function" && Object.getPrototypeOf(Plugin) === globalThis.HTMLElement && defined === 0);
  check("entry: doc and docVersion can be set", ["doc", "docVersion", "editCount", "docName"].every((p) => props.includes(p) && typeof Object.getOwnPropertyDescriptor(Plugin.prototype, p).set === "function"));

  console.log(ok ? "ALL OK" : "PROBLEMS FOUND");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
