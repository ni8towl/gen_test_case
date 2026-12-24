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

  // ------------------------------------------------------------------ the points the review found
  const base10 = fixture("synthetic_logic_61131_10.xml");
  const truth = (f, n) => E.truthRows(f, n).map((r) => (r[1] ? 1 : 0)).join("");
  // a connector that feeds two inputs is fan-out, not a loop
  const fanout = fixture("synthetic_logic_61131_10_mixed.xml").replace('<Connection refConnectionPointOutId="c"/>', '<Connection refConnectionPointOutId="cont2"/>')
    .replace('<FbdObject name="link" xsi:type="Continuation"><ConnectionPointOut connectionPointOutId="cont"/></FbdObject>',
      '<FbdObject name="link" xsi:type="Continuation"><ConnectionPointOut connectionPointOutId="cont"/></FbdObject><FbdObject name="LINK" xsi:type="Continuation"><ConnectionPointOut connectionPointOutId="cont2"/></FbdObject>');
  const fan = E.readPlc(parse(fanout));
  check("review: one connector feeding two inputs is read", fan.formula === "((Input1 or not (Input2)) ^ (Input1 or not (Input2)))", fan.formula);
  const loop = fixture("synthetic_logic_61131_10_mixed.xml").replace('<Connection refConnectionPointOutId="a"/>', '<Connection refConnectionPointOutId="cont"/>');
  check("review: a real loop through a connector is still refused", (refused(() => E.readPlc(parse(loop))) || "").includes("feeds back into itself"));
  // negation on a block output and on the output variable
  const nand = base10.replace('<OutputVariable parameterName="OUT">', '<OutputVariable parameterName="OUT" negated="true">');
  const nl = E.readPlc(parse(nand));
  check("review: a negated block output (NAND) is read", nl.formula === "not (Input1 and Input2)" && truth(nl.formula, 2) === "1110" && nl.graph.blocks["3"] === "NAND" && nl.graph.out_src === "3", nl.formula);
  const sinkNeg = base10.replace('<FbdObject identifier="EnaCls" xsi:type="DataSink">', '<FbdObject identifier="EnaCls" xsi:type="DataSink" negated="true">');
  const sl = E.readPlc(parse(sinkNeg));
  check("review: a negated output variable is read", truth(sl.formula, 2) === "1110" && sl.graph.blocks[sl.graph.out_src] === "NOT", sl.formula);
  const bothNeg = nand.replace('<FbdObject identifier="EnaCls" xsi:type="DataSink">', '<FbdObject identifier="EnaCls" xsi:type="DataSink" negated="true">');
  check("review: two negations cancel", truth(E.readPlc(parse(bothNeg)).formula, 2) === "0001");
  const srcNeg = base10.replace('<FbdObject identifier="QB2_Pos" xsi:type="DataSource">', '<FbdObject identifier="QB2_Pos" xsi:type="DataSource" negated="true">');
  check("review: a negated input variable is read", truth(E.readPlc(parse(srcNeg)).formula, 2) === "0010");
  const edge = base10.replace('<InputVariable parameterName="IN1">', '<InputVariable parameterName="IN1" edge="rising">');
  check("review: edge detection is named, not ignored", E.readPlc(parse(edge)).unsupported.join().includes("edge detection"));
  // several outputs
  const two = base10.replace('<Variable name="EnaCls">', '<Variable name="EnaOpn"><Type><TypeName>BOOL</TypeName></Type></Variable><Variable name="EnaCls">')
    .replace("</Network>", '<FbdObject identifier="EnaOpn" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="1"/></ConnectionPointIn></FbdObject></Network>');
  // a second output written by another result is named, not dropped
  check("review: an output with different logic is named, not dropped", E.readPlc(parse(two)).unsupported.join().includes("outputs with different logic (EnaCls, EnaOpn)"), E.readPlc(parse(two)).unsupported.join());
  // a second output written by the same result (EnaOpn and EnaCls of one interlocking): both outputs, one formula
  const sameResult = two.replace('<Connection refConnectionPointOutId="1"/></ConnectionPointIn></FbdObject></Network>', '<Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject></Network>');
  const bl = E.readPlc(parse(sameResult));
  check("two outputs, one result (IEC 61131-10): both read, nothing unsupported", !bl.unsupported.length && bl.outputs.map((o) => o.name + ":" + o.variable).join() === "EnaCls:Output1,EnaOpn:Output2" && bl.output.name === "EnaCls" && bl.formula === E.readPlc(parse(base10)).formula);
  // review: two sources of one input are one result
  const twoSrc = two.replace('<Connection refConnectionPointOutId="1"/></ConnectionPointIn></FbdObject></Network>',
    '<Connection refConnectionPointOutId="q9"/></ConnectionPointIn></FbdObject><FbdObject identifier="QB1_Pos" xsi:type="DataSource"><ConnectionPointOut connectionPointOutId="q9"/></FbdObject></Network>')
    .replace('identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/>', 'identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="1"/>');
  const ts = E.readPlc(parse(twoSrc));
  check("review: two sources of one input feeding two outputs are one result", !ts.unsupported.length && ts.outputs.length === 2, ts.unsupported.join() + " " + ts.formula);
  // review: the second output reached through a connector and a continuation is the same result
  const viaWire = two.replace('<Connection refConnectionPointOutId="1"/></ConnectionPointIn></FbdObject></Network>',
    '<Connection refConnectionPointOutId="c1"/></ConnectionPointIn></FbdObject><FbdObject name="W" xsi:type="Connector"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject><FbdObject name="W" xsi:type="Continuation"><ConnectionPointOut connectionPointOutId="c1"/></FbdObject></Network>');
  const vw = E.readPlc(parse(viaWire));
  check("review: two outputs through a connector to one block are one result", !vw.unsupported.length && vw.outputs.length === 2, vw.unsupported.join());
  // a local variable written in one place and read in another; names without regard to case
  const local = base10.replace('<FbdObject identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject>',
      '<FbdObject identifier="Tmp" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject><FbdObject identifier="TMP" xsi:type="DataSource"><ConnectionPointOut connectionPointOutId="t"/></FbdObject><FbdObject identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="t"/></ConnectionPointIn></FbdObject>')
    .replace('<FbdObject identifier="QB1_Pos" xsi:type="DataSource">', '<FbdObject identifier="qb1_pos" xsi:type="DataSource">');
  const ll = E.readPlc(parse(local));
  check("review: a local variable is followed, names match without case", ll.formula === "(Input1 and Input2)" && ll.unsupported.length === 0 && ll.inputs[0].name === "QB1_Pos", ll.formula + " " + ll.unsupported);
  // a damaged file
  const dup = base10.replace('<ConnectionPointOut connectionPointOutId="2"/>', '<ConnectionPointOut connectionPointOutId="1"/>');
  check("review: two objects on one point are refused", (refused(() => E.readPlc(parse(dup))) || "").startsWith("Two objects of the logic give their value from the same point"));
  const empty = base10.replace(/<InputVariables>[\s\S]*?<\/InputVariables>/, "<InputVariables/>");
  check("review: a block with no input is refused", (refused(() => E.readPlc(parse(empty))) || "").includes("has no input"));
  // a lone input wired to the output needs no gate in the drawing
  const lone = base10.replace('<FbdObject identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/>', '<FbdObject identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="1"/>');
  const lo = E.readPlc(parse(lone));
  check("review: a lone input goes straight to the output", lo.graph.out_src === "1" && !("1" in lo.graph.blocks), JSON.stringify(lo.graph));
  // the PLCopen reader: negated outputs
  const plc = fixture("synthetic_logic.xml"), plain = E.readPlc(parse(plc)).formula;
  // a damaged PLCopen file is refused with its reason; a broken part beside the logic is left out of the drawing
  check("PLCopen: a connection to nothing", (refused(() => E.readPlc(parse(plc.replace('refLocalId="2"', 'refLocalId="99"')))) || "").startsWith("A connection in the logic leads to nothing"));
  check("PLCopen: an output connected to nothing", (refused(() => E.readPlc(parse(plc.replace('refLocalId="3"', 'refLocalId="99"')))) || "").startsWith("A connection in the logic leads to nothing"));
  check("PLCopen: a loop", (refused(() => E.readPlc(parse(plc.replace('refLocalId="2"', 'refLocalId="3"')))) || "").startsWith("The logic feeds back into itself"));
  const pin = '<variable formalParameter="In3"><connectionPointIn/></variable></inputVariables>';
  check("PLCopen: an empty input of a gate is named", E.readPlc(parse(plc.replace("</inputVariables>", pin))).unsupported.join() === "a block AND with an input that is not connected");
  check("PLCopen: the unsupported block is named with the damage", (refused(() => E.readPlc(parse(plc.replace('refLocalId="2"', 'refLocalId="99"').replace('typeName="AND"', 'typeName="TON"')))) || "").endsWith("cannot test: TON."));
  const beside = (id, a, b) => `<block localId="${id}" typeName="AND"><inputVariables>${[a, b].map((r, i) => `<variable formalParameter="In${i + 1}"><connectionPointIn><connection refLocalId="${r}"/></connectionPointIn></variable>`).join("")}</inputVariables></block>`;
  const withBeside = (t) => { const r = E.readPlc(parse(plc.replace("<outVariable", t + "<outVariable"))); return r.formula === plain ? Object.keys(r.graph.blocks).join() : "other logic"; };
  check("PLCopen: broken parts beside the logic", withBeside(beside(20, 1, 98)) === "3" && withBeside(beside(20, 1, 21) + beside(21, 2, 20)) === "3" && withBeside(beside(20, 1, 2)) === "3,20");
  const plcNeg = plc.replace('<outVariable localId="4">', '<outVariable localId="4" negated="true">');
  const inNegText = plc.replace(/<inVariable localId="(\w+)"/, '<inVariable localId="$1" negated="true"');
  const ineg = E.readPlc(parse(inNegText));
  check("review: PLCopen, a negated input variable is read", ineg.formula !== plain && ineg.formula.includes("not (") && E.truthRows(ineg.formula, ineg.inputs.length).length > 0, ineg.formula);
  check("review: PLCopen, edge detection is named", E.readPlc(parse(plc.replace(/<inVariable localId="(\w+)"/, '<inVariable localId="$1" edge="rising"'))).unsupported.join().includes("edge detection"));
  const xorNeg = base10.replace('typeName="AND"', 'typeName="XOR"').replace('<InputVariable parameterName="IN2">', '<InputVariable parameterName="IN2" negated="true">');
  check("review: a negated operand of XOR is put in brackets", E.readPlc(parse(xorNeg)).formula === "(Input1 ^ (not (Input2)))" && E.checkFormula("(Input1 ^ (not (Input2)))", 2) === null);
  check("review: a name that starts like a constant is not one", E.readPlc(parse(base10.replace('identifier="QB2_Pos"', 'identifier="trueState"'))).unsupported.join() === "a value that is not an input (trueState)");
  check("review: PLCopen, a negated output variable is read", E.readPlc(parse(plcNeg)).formula === `not (${plain})`);
  const plcBlockNeg = plc.replace('<outputVariables><variable formalParameter="Out1">', '<outputVariables><variable formalParameter="Out1" negated="true">');
  const pb = E.readPlc(parse(plcBlockNeg));
  check("review: PLCopen, a negated block output is read", pb.formula === `not ${plain}` && Object.values(pb.graph.blocks).some((t) => /^N|XNOR/.test(t)), pb.formula);
  // review: an outVariable that writes a name the interface does not declare is a local value, not an output
  const ex = fs.readFileSync(path.join(ROOT, "examples", "interlocking_FBD_61131-3.xml"), "utf8"), exPlain = E.readPlc(parse(ex));
  const tmpOut = (ref) => ex.replace("</outVariable>", `</outVariable><outVariable localId="777"><position x="0" y="0" /><connectionPointIn><connection refLocalId="${ref}" /></connectionPointIn><expression>Tmp</expression></outVariable>`);
  for (const [label, ref] of [["the same result", "10000000009"], ["another result", "10000000001"]]) {
    const t = E.readPlc(parse(tmpOut(ref)));
    check(`review: PLCopen, an undeclared outVariable with ${label} is not an output`, t.outputs.length === 1 && t.outputs[0].name === "Output1" && !t.unsupported.length && t.formula === exPlain.formula, t.outputs.map((o) => o.name) + " " + t.unsupported);
  }
  const spaced = E.readPlc(parse(ex.replace("<expression>Output1</expression>", "<expression>\n Output1\n</expression>")));
  check("review: PLCopen, an output name with spaces around it is read", spaced.outputs.length === 1 && spaced.output.name === "Output1" && spaced.formula === exPlain.formula, spaced.output.name);
  const inOut = E.readPlc(parse(ex.replace(/<outputVars>/, "<inOutVars>").replace(/<\/outputVars>/, '</inOutVars><outputVars><variable name="Dummy"><type><BOOL/></type></variable></outputVars>')));
  check("review: PLCopen, an output declared as in-out counts", inOut.outputs.length === 1 && inOut.output.name === "Output1" && inOut.formula === exPlain.formula, inOut.outputs.map((o) => o.name).join());
  const back = ex.replace('<connection refLocalId="10000000009" formalParameter="Out1" />', '<connection refLocalId="778" />').replace("</outVariable>", '</outVariable><outVariable localId="777"><position x="0" y="0" /><connectionPointIn><connection refLocalId="10000000009" /></connectionPointIn><expression>Tmp</expression></outVariable><inVariable localId="778"><position x="0" y="0" /><connectionPointOut /><expression>Tmp</expression></inVariable>');
  check("review: PLCopen, a local value read back is named", E.readPlc(parse(back)).unsupported.join().includes("a local value read back (Tmp)"), E.readPlc(parse(back)).unsupported.join());
  const shown = E.readPlc(parse(ex.replace("</outVariable>", '</outVariable><inVariable localId="779"><position x="0" y="0" /><connectionPointOut /><expression>Output1</expression></inVariable>')));
  check("review: PLCopen, an output read back only to show it is still the output", shown.output.name === "Output1" && !shown.unsupported.length && shown.formula === exPlain.formula, shown.unsupported.join());
  const latch = E.readPlc(parse(ex.replace("<expression>Input6</expression>", "<expression>Output1</expression>")));
  check("review: PLCopen, an output fed back into the logic is named as feedback", latch.output.name === "Output1" && latch.unsupported.join().includes("feedback through an output (Output1)"), latch.unsupported.join());
  const global = ex.replace(/<outputVars>[\s\S]*?<\/outputVars>/, "");
  const gShown = E.readPlc(parse(global.replace("</outVariable>", '</outVariable><inVariable localId="779"><position x="0" y="0" /><connectionPointOut /><expression>Output1</expression></inVariable>')));
  check("review: PLCopen, nothing declared: an output read back only to show it is still the output", gShown.output.name === "Output1" && !gShown.unsupported.length, gShown.unsupported.join());
  const gLatch = E.readPlc(parse(global.replace("<expression>Input6</expression>", "<expression>Output1</expression>")));
  check("review: PLCopen, nothing declared: an output fed back is named as feedback", gLatch.output.name === "Output1" && gLatch.unsupported.join().includes("feedback through an output (Output1)"), gLatch.unsupported.join());

  // ------------------------------------------------------------------ a negation written negated="1"
  // XML allows "true" and "1" for a true value, "false" and "0" for a false one: both ways must give the same logic
  {
    const mixed10 = fixture("synthetic_logic_61131_10_mixed.xml"), read = (t) => JSON.stringify(E.readPlc(parse(t)));
    const put = (text, element) => (value) => { const t = text.replace(element, (m) => m + ` negated="${value}"`); if (t === text) throw new Error("nothing to negate: " + element); return t; };
    for (const [where, text, element] of [
      ["IEC 61131-10, an input of a block", base10, '<InputVariable parameterName="IN2"'], ["IEC 61131-10, the output of a block", base10, '<OutputVariable parameterName="OUT"'],
      ["IEC 61131-10, an input variable", base10, '<FbdObject identifier="QB2_Pos" xsi:type="DataSource"'], ["IEC 61131-10, the output variable", base10, '<FbdObject identifier="EnaCls" xsi:type="DataSink"'],
      ["IEC 61131-10, a connector", mixed10, '<FbdObject name="link" xsi:type="Connector"'], ["IEC 61131-10, a continuation", mixed10, '<FbdObject name="link" xsi:type="Continuation"'],
      ["PLCopen, an input of a block", plc, '<variable formalParameter="In1"'], ["PLCopen, the output of a block", plc, '<variable formalParameter="Out1"'],
      ["PLCopen, an input variable", plc, '<inVariable localId="1"'], ["PLCopen, the output variable", plc, '<outVariable localId="4"']]) {
      const as = put(text, element), none = read(text);
      check(`negated="1": ${where}`, read(as("1")) === read(as("true")) && read(as("1")) !== none && read(as("0")) === none && read(as("false")) === none);
    }
  }

  // ------------------------------------------------------------------ a switch position compared with a constant (EQ, NE)
  {
    // small diagrams made here: two BYTE inputs P and Q, a BOOL input F, the outputs Out and Out2, and the local variables T, U and C
    const src = (id, name, extra = "") => `<FbdObject xsi:type="DataSource" identifier="${name}"${extra}><ConnectionPointOut connectionPointOutId="${id}"/></FbdObject>`;
    const sink = (name, from, extra = "") => `<FbdObject xsi:type="DataSink" identifier="${name}"${extra}><ConnectionPointIn><Connection refConnectionPointOutId="${from}"/></ConnectionPointIn></FbdObject>`;
    // a pin is the id of a point; "!" in front is a negation on the pin, and an empty text is a pin with no connection
    const block = (type, id, pins, out = "", name = "") => `<FbdObject xsi:type="Block" typeName="${type}"${name && ` instanceName="${name}"`}><InputVariables>`
      + pins.map((p, i) => `<InputVariable parameterName="IN${i + 1}"${p[0] === "!" ? ' negated="true"' : ""}><ConnectionPointIn>${p ? `<Connection refConnectionPointOutId="${p.replace("!", "")}"/>` : ""}</ConnectionPointIn></InputVariable>`).join("")
      + `</InputVariables><OutputVariables><OutputVariable parameterName="OUT"${out}><ConnectionPointOut connectionPointOutId="${id}"/></OutputVariable></OutputVariables></FbdObject>`;
    const connector = (name, from, extra = "") => `<FbdObject xsi:type="Connector" name="${name}"${extra}><ConnectionPointIn><Connection refConnectionPointOutId="${from}"/></ConnectionPointIn></FbdObject>`;
    const continuation = (name, id) => `<FbdObject xsi:type="Continuation" name="${name}"><ConnectionPointOut connectionPointOutId="${id}"/></FbdObject>`;
    const NEG = ' negated="true"', variable = (n, t) => `<Variable name="${n}"><Type><TypeName>${t}</TypeName></Type></Variable>`;
    const read = (body, type = "BYTE") => E.readPlc(parse(`<Project xmlns="${E.NS_61131_10}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><Types><GlobalNamespace><FunctionBlock name="Cmp"><Parameters><InputVars>`
      + `${variable("P", type)}${variable("Q", type)}${variable("F", "BOOL")}</InputVars><OutputVars>${variable("Out", "BOOL")}${variable("Out2", "BOOL")}</OutputVars></Parameters><MainBody><BodyContent xsi:type="FBD"><Network>${body}</Network></BodyContent></MainBody></FunctionBlock></GlobalNamespace></Types></Project>`));
    // P compared by one block, the result and F on an AND gate
    const one = (type, constant, { pins = ["p", "k"], out = "", more = "", input = "P" } = {}) => src("p", input) + src("k", constant) + src("f", "F") + more + block(type, "e", pins, out, "Cmp1") + block("AND", "a", ["e", "f"]) + sink("Out", "a");
    const OPEN = "(Input1 and Input3)", CLOSED = "(not (Input1) and Input3)";
    const drawn = (l, neg) => JSON.stringify(l.graph) === JSON.stringify({ in_ids: { p: "P", f: "F" }, blocks: { a: "AND" }, block_inputs: { a: [["p", neg], ["f", false]] }, out_src: "a" });
    const is = (name, body, formula, extra = () => true) => { let l, why = ""; try { l = read(body); } catch (e) { why = e.message; } check("compare: " + name, l && l.formula === formula && !l.unsupported.length && extra(l), l ? l.formula + l.unsupported : why); };
    const no = (name, body, ...words) => { const m = refused(() => read(body)) || ""; check("compare: refused, " + name, !m.startsWith("other") && words.every((w) => m.includes(w)), m); };
    const asBefore = (name, body, named, type) => { const l = read(body, type); check("compare: refused as a block it cannot test, " + name, l.unsupported.includes(named), l.unsupported.join()); };

    // each row of the table; the drawing has no comparison, only the tile and its wire
    for (const [type, constant, closed] of [["EQ", 1, false], ["EQ", 2, true], ["NE", 1, true], ["NE", 2, false]])
      is(`${type}(position, ${constant}) is ${closed ? "closed" : "open"}`, one(type, String(constant)), closed ? CLOSED : OPEN, (l) => drawn(l, closed));
    // the ways to write the constant, in any letter case, on either pin
    for (const v of [1, 2]) for (const t of [`BYTE#${v}`, `byte#${v}`, `16#${v}`, `16#0${v}`, `BYTE#16#0${v}`, `Byte#16#${v}`])
      is(`the constant ${t}`, one("EQ", t), v === 1 ? OPEN : CLOSED);
    is("the constant on the first pin", one("NE", "2", { pins: ["k", "p"] }), OPEN, (l) => drawn(l, false));
    is("the block name in small letters", one("eq", "2"), CLOSED);
    // negations behind the comparison are read
    is("a negated output", one("EQ", "1", { out: NEG }), CLOSED, (l) => drawn(l, true));
    is("a negated output of EQ(position, 2)", one("EQ", "2", { out: NEG }), OPEN);
    is("a negated output of NE(position, 1)", one("NE", "1", { out: NEG }), OPEN);
    const two = (gate, more = "") => src("p", "P") + src("k", "1") + src("f", "F") + block("EQ", "e", ["p", "k"]) + more + gate + sink("Out", "a");
    is("the result negated at the gate", two(block("AND", "a", ["!e", "f"])), CLOSED, (l) => drawn(l, true));
    is("the result through a NOT block", two(block("AND", "a", ["n", "f"]), block("NOT", "n", ["e"])), CLOSED, (l) => drawn(l, true));
    is("the result through a connector", two(block("AND", "a", ["c", "f"]), connector("W", "e") + continuation("W", "c")), OPEN);
    is("the result through a negated connector", two(block("AND", "a", ["c", "f"]), connector("W", "e", NEG) + continuation("W", "c")), CLOSED);
    is("the result through a local variable", two(block("AND", "a", ["t", "f"]), sink("T", "e") + src("t", "T")), OPEN);
    is("the result goes straight to the output", src("p", "P") + src("k", "2") + block("NE", "e", ["p", "k"]) + sink("Out", "e"), "Input1", (l) => l.graph.out_src === "p" && !Object.keys(l.graph.blocks).length);
    is("EQ 2 straight to the output is drawn as a NOT", src("p", "P") + src("k", "2") + block("EQ", "e", ["p", "k"]) + sink("Out", "e"), "not (Input1)", (l) => l.graph.blocks[l.graph.out_src] === "NOT");
    // the way to the comparison
    is("the position through a connector", one("EQ", "1", { pins: ["c", "k"], more: connector("W", "p") + continuation("W", "c") }), OPEN, (l) => drawn(l, false));
    is("the position through a local variable", one("EQ", "2", { pins: ["t", "k"], more: sink("T", "p") + src("t", "T") }), CLOSED, (l) => drawn(l, true));
    is("the constant through a connector", one("EQ", "2", { pins: ["p", "c"], more: connector("W", "k") + continuation("W", "c") }), CLOSED);
    is("one input compared twice, open and closed", src("p", "P") + src("k", "1") + src("m", "2") + block("EQ", "e", ["p", "k"]) + block("EQ", "g", ["p", "m"]) + block("OR", "a", ["e", "g"]) + sink("Out", "a"), "(Input1 or not (Input1))");
    is("one input compared, another connected directly", src("p", "P") + src("q", "Q") + src("k", "1") + block("EQ", "e", ["p", "k"]) + block("AND", "a", ["e", "q"]) + sink("Out", "a"), "(Input1 and Input2)");
    is("a BYTE input that is only connected directly", src("p", "P") + src("f", "F") + block("AND", "a", ["p", "f"]) + sink("Out", "a"), OPEN);
    is("two outputs, each from its own equal comparison", src("p", "P") + src("k", "1") + src("m", "2") + block("EQ", "e", ["p", "k"]) + block("NE", "g", ["p", "m"]) + sink("Out", "e") + sink("Out2", "g"), "Input1", (l) => l.outputs.length === 2);
    check("compare: two outputs, open and closed, are different logic", read(src("p", "P") + src("k", "1") + src("m", "2") + block("EQ", "e", ["p", "k"]) + block("EQ", "g", ["p", "m"]) + sink("Out", "e") + sink("Out2", "g")).unsupported.join() === "outputs with different logic (Out, Out2)");

    // a negation in front of the comparison
    const NEGATION = "with a negation in front of the block";
    no("a negation on the position pin", one("EQ", "1", { pins: ["!p", "k"] }), "EQ Cmp1", "P", NEGATION);
    no("a negation on the constant pin", one("NE", "2", { pins: ["p", "!k"] }), "NE Cmp1", NEGATION);
    no("a negation written 1 on the position pin", one("EQ", "1", { pins: ["!p", "k"] }).replace('negated="true"', 'negated="1"'), NEGATION);
    is("a negated output written 1", one("EQ", "1", { out: ' negated="1"' }), CLOSED);
    no("a negated position tile", src("p", "P", NEG) + src("k", "1") + block("EQ", "e", ["p", "k"]) + sink("Out", "e"), NEGATION);
    no("a negated connector before the block", one("EQ", "1", { pins: ["c", "k"], more: connector("W", "p", NEG) + continuation("W", "c") }), NEGATION);
    no("a negated local variable before the block", one("EQ", "1", { pins: ["t", "k"], more: sink("T", "p", NEG) + src("t", "T") }), NEGATION);
    // other constants: the message names the block and the value
    for (const c of ["0", "3", "4", "12", "21", "-1", "1.0", "BYTE#0", "BYTE#16#03", "16#10", "16#12", "INT#1", "2#1", "TRUE"]) no(`the constant ${c}`, one("EQ", c), "EQ Cmp1", "P", `with ${c}.`);
    no("NE with 0", one("NE", "0"), "NE Cmp1", "with 0.");
    // compared here, connected directly there
    const MIXED = "The input P is compared with a constant in one place, and connected directly to a gate or an output in another place.";
    const both = (gates, more = "") => src("p", "P") + src("k", "1") + block("EQ", "e", ["p", "k"]) + more + gates;
    no("compared, and direct to the same gate", both(block("AND", "a", ["e", "p"]) + sink("Out", "a")), MIXED);
    no("compared, and direct from a second tile", both(block("AND", "a", ["e", "p2"]) + sink("Out", "a"), src("p2", "p")), MIXED);
    no("compared, and direct through a local variable", both(block("AND", "a", ["e", "t"]) + sink("Out", "a"), sink("T", "p") + src("t", "T")), MIXED);
    no("compared, and direct to a NOT block", both(block("NOT", "n", ["p"]) + block("AND", "a", ["e", "n"]) + sink("Out", "a")), MIXED);
    no("compared, and direct to an output", both(sink("Out", "e") + sink("Out2", "p")), MIXED);
    // refused as before
    asBefore("a BOOL input", one("EQ", "1"), "EQ", "BOOL");
    asBefore("an INT input", one("NE", "1"), "NE", "INT");
    asBefore("two inputs", src("p", "P") + src("q", "Q") + block("EQ", "e", ["p", "q"]) + sink("Out", "e"), "EQ");
    asBefore("the result of a gate", src("p", "P") + src("q", "Q") + src("k", "1") + block("AND", "a", ["p", "q"]) + block("EQ", "e", ["a", "k"]) + sink("Out", "e"), "EQ");
    asBefore("the result of a comparison", src("p", "P") + src("k", "1") + block("EQ", "e", ["p", "k"]) + block("EQ", "g", ["e", "k"]) + sink("Out", "g"), "EQ");
    asBefore("three pins", one("EQ", "1", { pins: ["p", "k", "k"] }), "EQ");
    asBefore("a pin with no connection", src("p", "P") + src("f", "F") + block("EQ", "e", ["p", ""]) + sink("Out", "f"), "EQ");
    asBefore("another comparison", one("GT", "1"), "GT");
    no("a local variable that feeds itself, compared", src("k", "1") + src("t", "T") + sink("T", "t") + block("EQ", "e", ["t", "k"]) + sink("Out", "e"), "feeds back into itself");
    no("a loop through a comparison", src("k", "1") + sink("T", "e") + src("t", "T") + block("EQ", "e", ["t", "k"]) + sink("Out", "e"), "feeds back into itself");
  }

  // ------------------------------------------------------------------ the BehaviorDescriptions of the SCL file
  const bds = E.readBehaviors(scd);
  check("behaviour: both found, with their place", bds.length === 2 && bds[0].name === "BayInterlock" && bds[0].path === "S1/V1/B1/Interlocking" && bds[1].path === "S1/V1/B2/Pending" && bds[0].format === "IEC 61131");
  check("behaviour: implemented variables get the address", bds[0].inputs.map((v) => v.address).join() === "DEMO1CTRL/XSWI1.Pos.stVal,DEMO1CTRL/XSWI2.Pos.stVal,DEMO1CTRL/XSWI2.Loc.stVal"
    && bds[0].outputs[0].address === "DEMO1CTRL/CILO1.EnaCls.stVal" && bds[0].inputs.every((v) => !v.problem));
  check("behaviour: specified only, the reason is given", bds[1].inputs[0].address === "" && bds[1].inputs[0].problem === "Logical node XSWI1 is specified for the function, but not implemented in an IED yet."
    && bds[1].outputs[0].problem === "Logical node CILO1 is specified for the function, but not implemented in an IED yet.");
  check("behaviour: a missing logical node", bds[1].inputs[1].problem === "The logical node of QB2_Pos is not in the SCD file.");
  // only the elements of the 6-100 namespace and LNodes of the SCL namespace count
  const vendor = fixture("synthetic_behavior.scd").replace('xmlns:e6=', 'xmlns:v="urn:vendor" xmlns:e6=')
    .replace('<Private type="eIEC61850-6-100">', '<Private type="vendor"><v:BehaviorDescription name="BayInterlock" format="x"><v:InputVar varName="QB1_Pos"/><v:InputVar varName="QB2_Pos"/><v:OutputVar varName="EnaCls"/></v:BehaviorDescription><v:LNode uuid="u-xswi1" iedName="WRONG" ldInst="X" lnClass="XSWI" lnInst="9"/></Private><Private type="eIEC61850-6-100">');
  const vb = E.readBehaviors(parse(vendor));
  check("behaviour: another vendor's elements are left alone", vb.length === 2 && vb[0].inputs[0].address === "DEMO1CTRL/XSWI1.Pos.stVal");
  const noClass = fixture("synthetic_behavior.scd").replace('<LNode uuid="u-xswi1" iedName="DEMO1" ldInst="CTRL" lnClass="XSWI" lnInst="1"/>', '<LNode uuid="u-xswi1" iedName="DEMO1" ldInst="CTRL" lnInst="1"/>');
  check("behaviour: a logical node without class is not used", E.readBehaviors(parse(noClass))[0].inputs[0].problem === "The logical node of QB1_Pos is not in the SCD file.");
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
  const twoBays = [bds[0], { ...bds[0], path: "S1/V1/B9/Interlocking", id: "S1/V1/B9/Interlocking/BayInterlock" }];
  check("match: the same description in two bays: both listed, none guessed", E.fittingBehaviors(twoBays, logic).length === 2 && E.matchBehavior(twoBays, logic) === null);
  check("match: the user chooses one by its path", E.matchBehavior(twoBays, logic, "S1/V1/B9/Interlocking/BayInterlock").behavior.path === "S1/V1/B9/Interlocking"
    && E.matchBehavior(twoBays, logic, "nowhere") === null);
  check("match: ids are unique, a repeat gets a number", bds[0].id === "S1/V1/B1/Interlocking/BayInterlock"
    && E.readBehaviors(parse(fixture("synthetic_behavior.scd").replace("</Function>\n        <LNode", '</Function><Function name="Interlocking"><Private type="eIEC61850-6-100"><e6:BehaviorDescription name="BayInterlock"/></Private></Function>\n        <LNode'))).map((b) => b.id).includes("S1/V1/B1/Interlocking/BayInterlock (2)"));
  check("match: names without regard to case", !!E.matchBehavior(bds, { program: "bayinterlock", inputs: [{ name: "qb1_pos" }, { name: "QB2_POS" }], output: { name: "enacls" } }));
  // the review: a block reached twice, once through a negated local variable; a negated operand of XOR
  const twice = fixture("synthetic_logic_61131_10.xml").replace('<FbdObject identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject>',
    '<FbdObject identifier="Tmp" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="3"/></ConnectionPointIn></FbdObject><FbdObject identifier="Tmp" xsi:type="DataSource"><ConnectionPointOut connectionPointOutId="t1"/></FbdObject><FbdObject identifier="Tmp" xsi:type="DataSource" negated="true"><ConnectionPointOut connectionPointOutId="t2"/></FbdObject>'
    + '<FbdObject typeName="XOR" xsi:type="Block"><InputVariables><InputVariable parameterName="IN1"><ConnectionPointIn><Connection refConnectionPointOutId="t1"/></ConnectionPointIn></InputVariable><InputVariable parameterName="IN2"><ConnectionPointIn><Connection refConnectionPointOutId="t2"/></ConnectionPointIn></InputVariable></InputVariables><OutputVariables><OutputVariable parameterName="OUT"><ConnectionPointOut connectionPointOutId="x"/></OutputVariable></OutputVariables></FbdObject>'
    + '<FbdObject identifier="EnaCls" xsi:type="DataSink"><ConnectionPointIn><Connection refConnectionPointOutId="x"/></ConnectionPointIn></FbdObject>');
  const tw = E.readPlc(parse(twice));
  check("review: a block reached twice keeps its type, the wire carries the negation", E.truthRows(tw.formula, 2).every((r) => r[1] === true) && tw.graph.blocks["3"] === "AND"
    && JSON.stringify(tw.graph.block_inputs[tw.graph.out_src]) === JSON.stringify([["3", false], ["3", true]]), tw.formula);
  check("match: a variable the description lacks: none", E.matchBehavior(bds, { ...logic, output: { name: "EnaOpn" }, outputs: [{ name: "EnaOpn" }] }) === null);
  check("match: every output must be a variable of it", E.matchBehavior(bds, { ...logic, outputs: [logic.output, { name: "EnaOpn" }] }) === null);

  // the plan, end to end, with the addresses of the SCL file
  const signals = { control: m.inputs.map((v, i) => E.makeSignal({ role: "control", variable: "Input" + (i + 1), address: v.address, source: "scl" })),
    assess: E.makeSignal({ role: "assess", variable: "Output1", address: m.output.address, source: "scl" }), command: null };
  const plan = E.makeTestPlan({ name: "t", formula: logic.formula, signals, testType: "switchgear", method: "every combination", origin: "scl file reference", reference: m.behavior.path + "/" + m.behavior.name }, scd);
  check("plan: made from the SCL addresses", plan.device === "DEMO1" && plan.logic.origin === "scl file reference" && plan.signals.control.every((s) => s.source === "scl") && E.exportStationScout(plan).problems.length === 0);

  // no logic file: bind by shape (one output, as many inputs), never guess between several or switch from the chosen one
  {
    const bs = E.readBehaviors(parse(fixture("synthetic_behavior.scd")));
    check("shape: every BehaviorDescription with one output when nothing is drawn", E.shapedBehaviors(bs, 0).map((b) => b.name).join() === "BayInterlock,PendingInterlock");
    check("shape: two inputs, the one with two inputs", E.shapedBehaviors(bs, 2).map((b) => b.name).join() === "PendingInterlock" && E.bindBehavior(bs, 2).behavior.name === "PendingInterlock");
    check("shape: several fit, none is guessed", E.bindBehavior(bs, 0) === null);
    const b1 = bs.find((b) => b.name === "BayInterlock"), m = E.bindBehavior(bs, 0, b1.id);
    check("shape: the chosen one, inputs in the order of the file", m.behavior === b1 && m.inputs.map((v) => v.varName).join() === "QB1_Pos,QB2_Pos,Spare" && m.output.varName === "EnaCls" && m.inputs[0].address === "DEMO1CTRL/XSWI1.Pos.stVal");
    check("shape: a choice that does not fit this shape is no choice", E.bindBehavior(bs, 2, b1.id).behavior.name === "PendingInterlock");
    // once bound, the names decide: Input1 stays QB1_Pos even when the file lists its variables in another order
    const bound = E.bindingOf(m), swapped = E.readBehaviors(parse(fixture("synthetic_behavior.scd").replace(/(<e6:InputVar varName="QB1_Pos"[^>]*\/>)(\s*)(<e6:InputVar varName="QB2_Pos" lnodeUuid="u-xswi2"[^>]*\/>)/, "$3$2$1")));
    const again = E.rebindBehavior(swapped, bound, 3);
    check("bind: the names decide, not the order", swapped.find((b) => b.name === "BayInterlock").inputs[0].varName === "QB2_Pos" && again.m.inputs.map((v) => v.varName).join() === "QB1_Pos,QB2_Pos,Spare");
    check("bind: another number of inputs waits", E.rebindBehavior(bs, bound, 2).m === null && E.rebindBehavior(bs, bound, 2).need === 3 && !E.rebindBehavior(bs, bound, 2).gone);
    check("bind: a file without it ends the binding", E.rebindBehavior(bs, { ...bound, key: "S9/X" }, 3).gone && E.rebindBehavior(bs, { ...bound, out: "Nope", outs: ["Nope"] }, 3).gone);
    check("bind: an older binding without outs still works by its out", !!E.rebindBehavior(bs, { key: bound.key, ins: bound.ins, out: bound.out }, 3).m);
  }
  // ------------------------------------------------------------------ the function list: by voltage level and bay
  {
    const bs = E.readBehaviors(parse(fixture("synthetic_behavior.scd")));
    const blk = (program, ins, out, unsupported = []) => ({ program, problem: "", logic: { program, inputs: ins.map((name) => ({ name })), output: { name: out }, outputs: [{ name: out }], unsupported } });
    const flat = (g) => g.flatMap((v) => v.bays.flatMap((b) => b.items.map((it) => ({ ...it, vl: v.voltageLevel, bay: b.bay }))));
    check("functions: the place of each BehaviorDescription", bs[0].place.substation === "S1" && bs[0].place.voltageLevel === "V1" && bs[0].place.bay === "B1" && bs[1].place.bay === "B2");
    const none = E.functionList(bs, []), nf = flat(none);
    check("functions: grouped by voltage level, then bay, in file order", none.length === 1 && none[0].voltageLevel === "V1" && none[0].bays.map((b) => b.bay).join() === "B1,B2"
      && nf.map((x) => x.where).join() === "Interlocking,Pending");
    check("functions: no logic file, no block", nf.every((x) => x.state === "nologic" && x.block === null && x.note === "No logic file loaded."));
    const generic = flat(E.functionList(bs, [blk("Generic", ["QB1_Pos", "QB2_Pos"], "EnaCls")]));
    check("functions: one block serves the function in every bay it fits", generic.every((x) => x.block === "Generic"));
    check("functions: ready when every signal has an address, else the missing ones are counted", generic[0].state === "ready" && generic[0].note === ""
      && generic[1].state === "addresses" && generic[1].note === "3 of 3 signals have no address yet.", generic.map((x) => x.note).join("|"));
    const named = flat(E.functionList(bs, [blk("Generic", ["QB1_Pos", "QB2_Pos"], "EnaCls"), blk("bayinterlock", ["QB1_Pos", "Spare"], "EnaCls")]));
    check("functions: the block with the function's name comes first, case ignored", named[0].block === "bayinterlock" && named[1].block === "Generic");
    const broken = flat(E.functionList(bs, [{ program: "BayInterlock", logic: null, problem: "The output of the logic is not connected." }]));
    check("functions: a block of its name that cannot be read is named", broken[0].state === "problem" && broken[0].note === "The output of the logic is not connected." && broken[1].state === "nologic" && broken[1].note === "No logic block of the logic file fits it.");
    const other = flat(E.functionList(bs, [blk("BayInterlock", ["Z"], "EnaCls")]));
    check("functions: a block of its name with other variables is not called unreadable", other[0].state === "nologic" && other[0].note === "The logic block BayInterlock has other variables than the function.", other[0].note);
    const timer = flat(E.functionList(bs, [blk("BayInterlock", ["QB1_Pos"], "EnaCls", ["TON"])]));
    check("functions: a block with parts the tool cannot test", timer[0].state === "problem" && timer[0].note.includes("TON"));
    const both = flat(E.functionList(bs, [blk("BayInterlock", ["QB1_Pos"], "EnaCls", ["TON"]), blk("Generic", ["QB1_Pos", "QB2_Pos"], "EnaCls")]));
    check("functions: a block that can be tested comes before one that cannot", both[0].block === "Generic" && both[0].state === "ready");
    const loose = flat(E.functionList([{ ...bs[0], id: "S1/V1/Station/BayInterlock", path: "S1/V1/Station", place: { substation: "S1", voltageLevel: "V1", bay: "" } }], []));
    check("functions: one outside a bay is listed under no bay, with its whole path", loose.length === 1 && loose[0].bay === "" && loose[0].where === "S1/V1/Station");
  }
  // only a node that is specified but not placed in an IED is marked "specified"
  {
    const bs = E.readBehaviors(parse(fixture("synthetic_behavior.scd"))), pend = bs.find((b) => b.name === "PendingInterlock"), impl = bs.find((b) => b.name === "BayInterlock");
    check("specified: set only for a node not in an IED yet", pend.inputs.concat(pend.outputs).some((v) => v.specified && /not implemented in an IED yet/.test(v.problem))
      && pend.inputs.concat(pend.outputs).every((v) => !!v.specified === /not implemented in an IED yet/.test(v.problem)) && impl.inputs.concat(impl.outputs).every((v) => !v.specified));
  }
  // ------------------------------------------------------------------ the drawing says the same as the formula
  // Every logic read in this file is drawn from its graph; the graph, worked out for every combination of the
  // inputs, must give the same answers as the formula.
  const OPS = { AND: (v) => v.every(Boolean), OR: (v) => v.some(Boolean), XOR: (v) => v.filter(Boolean).length % 2 === 1, NOT: (v) => !v[0] };
  // every combination of the inputs, Input1 first, whether or not the formula uses each input
  const combos = (n) => Array.from({ length: 2 ** n }, (_, k) => Array.from({ length: n }, (_, i) => ((k >> (n - 1 - i)) & 1) === 1));
  // the formula worked out directly: every block and every negation in it is in brackets, so JavaScript can read it
  const formulaRows = (l) => { const f = new Function("x", "return " + l.formula.replace(/Input(\d+)/g, "x[$1-1]").replace(/\bnot\b/g, "!").replace(/\band\b/g, "&&").replace(/\bor\b/g, "||").replace(/\^/g, "!=") + ";");
    return combos(l.inputs.length).map((c) => (f(c) ? 1 : 0)).join(""); };
  const graphRows = (l) => combos(l.inputs.length).map((combo) => {
    const value = (id) => {
      if (id in l.graph.in_ids) return combo[l.inputs.findIndex((i) => i.name === l.graph.in_ids[id])];
      // the page upper-cases the type; NAND, NOR and XNOR are AND, OR and XOR with a negated result
      const t = String(l.graph.blocks[id]).toUpperCase(), base = { NAND: "AND", NOR: "OR", XNOR: "XOR" }[t] || t;
      if (!OPS[base]) throw new Error("drawing = formula: unknown block type " + t);
      const r = OPS[base](l.graph.block_inputs[id].map(([ref, n]) => value(ref) !== n));
      return base !== t ? !r : r;
    };
    return value(l.graph.out_src) ? 1 : 0;
  }).join("");
  const samples = [["the example (PLCopen)", fs.readFileSync(path.join(ROOT, "examples", "interlocking_FBD_61131-3.xml"), "utf8")], ["synthetic_logic.xml", plc], ["negated input (PLCopen)", inNegText],
    ["negated block output (PLCopen)", plcBlockNeg], ["negated output (PLCopen)", plcNeg], ["synthetic_logic_61131_10.xml", base10], ["mixed", fixture("synthetic_logic_61131_10_mixed.xml")],
    ["fan-out", fanout], ["NAND", nand], ["negated sink", sinkNeg], ["two negations", bothNeg], ["negated source", srcNeg], ["local variable", local], ["lone input", lone], ["XOR with a negated input", xorNeg], ["one block reached twice", twice],
    ["block type in small letters (PLCopen)", plc.replace('typeName="AND"', 'typeName="and"')],
    ["negated input straight to the output (PLCopen)", inNegText.replace('<connection refLocalId="3"/></connectionPointIn><expression>Lock', '<connection refLocalId="1"/></connectionPointIn><expression>Lock')],
    ["negated input straight to a negated output (PLCopen)", inNegText.replace('<outVariable localId="4">', '<outVariable localId="4" negated="true">').replace('<connection refLocalId="3"/></connectionPointIn><expression>Lock', '<connection refLocalId="1"/></connectionPointIn><expression>Lock')]];
  if (process.env.BEHAVIOR_SAMPLES) for (const n of fs.readdirSync(process.env.BEHAVIOR_SAMPLES).filter((n) => /\.xml$/i.test(n))) samples.push(["S.E.T. file", fs.readFileSync(path.join(process.env.BEHAVIOR_SAMPLES, n), "utf8")]);
  for (const [name, text] of samples) {
    const l = E.readPlc(parse(text)), want = formulaRows(l), got = graphRows(l);
    check("drawing = formula: " + name, got === want, `${want} ${got}`);
    if (/straight to/.test(name)) check("drawing = formula: " + name + " is a direct wire", l.graph.out_src in l.graph.in_ids || /^not:/.test(l.graph.out_src), JSON.stringify(l.graph));
  }

  // ------------------------------------------------------------------ a file with many logic blocks
  // A project export holds one block per function. Every block is named and read on its own; a block that cannot be
  // read gives its problem, and the others still come. readPlc without a name keeps reading the first block.
  {
    const pou = plc.match(/<pou [\s\S]*?<\/pou>/)[0], name = pou.match(/<pou name="([^"]*)"/)[1];
    const second = pou.replace(`name="${name}"`, 'name="Second"').replace(/typeName="AND"/g, 'typeName="OR"');
    const noOut = '<pou name="Helper" pouType="function"><interface/><body><FBD/></body></pou>';
    const broken = pou.replace(`name="${name}"`, 'name="Broken"').replace(/<outVariable [\s\S]*?<\/outVariable>/, (o) => o.replace(/<connectionPointIn>[\s\S]*?<\/connectionPointIn>/, "<connectionPointIn/>"));
    const many = plc.replace(pou, pou + noOut + second + broken), doc = parse(many);
    check("many blocks (PLCopen): every block with an output is named, in file order", E.logicBlocks(doc).join() === `${name},Second,Broken`, E.logicBlocks(doc).join());
    const all = E.readPlcAll(doc);
    check("many blocks (PLCopen): each block read on its own", all[0].logic.formula === plain && all[1].logic.program === "Second" && all[1].logic.formula === plain.replace(/and/g, "or"));
    check("many blocks (PLCopen): a block that cannot be read gives its problem, the others still come", !all[2].logic && /not connected/.test(all[2].problem), all[2].problem);
    check("many blocks (PLCopen): a block chosen by name, case ignored", E.readPlc(doc, "second").program === "Second" && E.readPlc(doc).program === name);
    let missing = ""; try { E.readPlc(doc, "Nope"); } catch (e) { missing = e.message; }
    check("many blocks (PLCopen): a name that is not there is said", missing === "The file has no logic block named Nope.", missing);
    const fb = base10.match(/<FunctionBlock [\s\S]*?<\/FunctionBlock>/)[0], fbName = fb.match(/<FunctionBlock [^>]*name="([^"]*)"/)[1];
    const fb2 = fb.replace(`name="${fbName}"`, 'name="OtherBay"'), doc10 = parse(base10.replace(fb, fb + fb2));
    // a unit that writes no output is not a logic block, whatever else is wrong in it
    const helper = '<FunctionBlock name="Helper"><Parameters><InputVars><Variable name="A"/></InputVars></Parameters></FunctionBlock>';
    check("many blocks (IEC 61131-10): a unit that writes no output is not listed", E.logicBlocks(parse(base10.replace(fb, fb + helper))).join() === fbName);
    let dup = ""; try { E.logicBlocks(parse(plc.replace(pou, pou + pou.replace(`name="${name}"`, `name="${name.toLowerCase()}"`)))); } catch (e) { dup = e.message; }
    check("many blocks: two blocks of one name (case ignored) are refused", dup === `The file has two logic blocks named ${name} and ${name.toLowerCase()}. Give each block its own name.`, dup);
    check("many blocks (IEC 61131-10): both blocks named and read", E.logicBlocks(doc10).join() === `${fbName},OtherBay` && E.readPlcAll(doc10).every((x) => x.logic && x.logic.format === "IEC 61131-10") && E.readPlc(doc10, "otherbay").program === "OtherBay");
  }

  // ------------------------------------------------------------------ several outputs in the plan and the file
  {
    const sig = (role, variable, address) => E.makeSignal({ role, variable, address });
    const plan = E.buildTestPlan({ name: "Two outputs", formula: "Input1 and Input2", testType: "switchgear", method: "every combination", device: "D1",
      signals: { control: [sig("control", "Input1", "D1/XSWI1.Pos.stVal"), sig("control", "Input2", "D1/XSWI2.Pos.stVal")], assess: sig("assess", "Output1", "D1/CILO1.EnaOpn.stVal"),
        assessMore: [sig("assess", "Output2", "D1/CILO1.EnaCls.stVal")] } });
    const file = JSON.parse(E.exportStationScout(plan).text), tc = file.testCases[0];
    check("two outputs: both in the assess group, in order", JSON.stringify(tc.signalGroups[1].signalRefs) === JSON.stringify(["D1/CILO1.EnaOpn.stVal", "D1/CILO1.EnaCls.stVal"]));
    check("two outputs: each step expects the same value of both", tc.testSteps.every((st, k) => st.expected[2].value === plan.steps[k].expected && st.expected[3].value === plan.steps[k].expected && st.expected[3].signalRef === "D1/CILO1.EnaCls.stVal"));
    check("two outputs: the file passes the format check", E.exportStationScout(plan).problems.length === 0);
    const one = E.buildTestPlan({ name: "One", formula: "Input1 and Input2", testType: "switchgear", method: "every combination",
      signals: { control: plan.signals.control, assess: plan.signals.assess } });
    check("one output: the plan has no assessMore, as before", !("assessMore" in one.signals));
    let wrong = ""; try { E.buildTestPlan({ name: "x", formula: "Input1", testType: "switchgear", signals: { control: [plan.signals.control[0]], assess: plan.signals.assess, assessMore: [sig("assess", "Output7", "")] } }); } catch (e) { wrong = e.message; }
    check("two outputs: a misnamed second output is a fault of the calling code", /Output2/.test(wrong), wrong);
    // the PLCopen file of an interlocking: one OR feeds EnaOpn and EnaCls
    const pou = plc.match(/<pou [\s\S]*?<\/pou>/)[0], outVar = pou.match(/<outVariable [\s\S]*?<\/outVariable>/)[0], outName = outVar.match(/<expression>([^<]*)</)[1];
    const twoOut = plc.replace(outVar, outVar + outVar.replace(/localId="[^"]*"/, 'localId="99990"').replace(`<expression>${outName}<`, "<expression>Second<"))
      .replace("</outputVars>", '<variable name="Second"><type><BOOL/></type></variable></outputVars>');
    const r2 = E.readPlc(parse(twoOut));
    check("two outputs, one result (PLCopen): both read, one formula", !r2.unsupported.length && r2.outputs.map((o) => o.name).join() === `${outName},Second` && r2.formula === plain);
  }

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
