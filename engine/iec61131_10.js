// Reading a logic diagram in the XML exchange format of IEC 61131-10 (the format the S.E.T. Logic Editor exports).
// The result has the same shape as readPlc in plcopen.js, so every caller treats both formats alike.
// Only the function block diagram (FBD) is read, with the blocks the tool can test: AND, OR, XOR and NOT,
// and negation on any input or output of a block, a variable or a connector.
//
// Every value is treated as on or off. An input of another type, such as a BYTE bound to a double point switch
// position, is the position of a switch in a switchgear test: open or closed.
//
// A BYTE position may also be compared with a constant (EQ or NE, with 1 for open or 2 for closed). Such a block is
// read as the input itself, or as the input with a negation. A position connected directly to a gate is read as "open".
import { PlanError } from "./errors.js";
import { MAX_INPUTS } from "./formula.js";
import { makeSignal, outputVariable } from "./signals.js";
import { all, kids, attr } from "./xml.js";

/** The namespace of the IEC 61131-10 XML format. A file is read by this module when its root element has it. */
export const NS_61131_10 = "www.iec.ch/public/TC65SC65BWG7TF10";
const TESTABLE = ["AND", "OR", "XOR", "NOT"];
const COMPARISONS = ["EQ", "NE"];
const NEGATED_TYPE = { AND: "NAND", OR: "NOR", XOR: "XNOR" };

const kid = (e, name) => (e ? kids(e, name)[0] : undefined);
const kindOf = (e) => { const t = e.getAttributeNS("http://www.w3.org/2001/XMLSchema-instance", "type") || attr(e, "xsi:type"); return t.split(":").pop(); };
const sourceOf = (point) => { const c = kid(point, "Connection"); return c ? attr(c, "refConnectionPointOutId") : ""; };
const negated = (e) => !!e && attr(e, "negated") === "true";
// edge detection or a stored value on a connection changes what the logic does in time: the tool cannot test that
const special = (e) => !!e && ((attr(e, "edge") && attr(e, "edge") !== "none") || (attr(e, "storage") && attr(e, "storage") !== "none"));
// a constant, and the ways to write the two positions of a switch: 1, BYTE#1, 16#1, BYTE#16#01
const isConstant = (s) => /^(true|false)$|^[-+]?\d|^\w+#/i.test(s);
const POSITION = /^(?:BYTE#)?(?:16#)?0*([12])$/i;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when the document is an IEC 61131-10 XML file. */
export const is61131_10 = (doc) => !!doc && !!doc.documentElement && doc.documentElement.localName === "Project" && doc.documentElement.namespaceURI === NS_61131_10;

/**
 * Reads an IEC 61131-10 XML document: the first function block or program that writes an output variable.
 * Its input variables, in the order of the file, become Input1..InputN; its output variable becomes Output1.
 * The file holds no IEC 61850 address: the addresses come from the BehaviorDescription of the SCL file (see behavior.js).
 * Names are compared without regard to case, as IEC 61131-3 does; the declared spelling is kept.
 * @param {XMLDocument} doc
 * @returns {import("./plcopen.js").PlcLogic & {format: string}}
 */
export function read61131_10(doc, program = null) {
  const units = all(doc, "FunctionBlock").concat(all(doc, "Program")).filter((u) => program == null || same(attr(u, "name"), program));
  for (const unit of units) {
    const params = kid(unit, "Parameters");
    const names = (group) => (params ? all(params, group).flatMap((g) => kids(g, "Variable").map((v) => attr(v, "name"))) : []);
    const inputs = names("InputVars"), outputs = names("OutputVars");
    const key = (n) => String(n).toUpperCase();
    const bytes = new Set((params ? all(params, "InputVars").flatMap((g) => kids(g, "Variable")) : [])
      .filter((v) => { const t = kid(kid(v, "Type"), "TypeName"); return !!t && key(t.textContent.trim()) === "BYTE"; }).map((v) => key(attr(v, "name"))));
    const inputOf = new Map(inputs.map((n) => [key(n), n])), outputOf = new Map(outputs.map((n) => [key(n), n]));
    // every object of the diagram, by the id of the point it gives its value from
    const from = new Map(), sinks = [], blocks = [], connectors = new Map(), unsupported = new Set();
    const give = (id, value) => {
      if (!id) return;
      if (from.has(id)) throw new PlanError(`Two objects of the logic give their value from the same point (${id}). Check the file.`);
      from.set(id, value);
    };
    for (const body of all(unit, "BodyContent")) {
      if (kindOf(body) !== "FBD") { unsupported.add(kindOf(body) || "a body that is not a function block diagram"); continue; }
      for (const o of all(body, "FbdObject")) {
        const kind = kindOf(o);
        if (kind === "Block") {
          const type = attr(o, "typeName").toUpperCase(), outs = all(o, "OutputVariable");
          if (!TESTABLE.includes(type) && !COMPARISONS.includes(type)) unsupported.add(attr(o, "typeName"));
          const inVars = all(o, "InputVariable");
          if (!inVars.length) throw new PlanError(`The block ${attr(o, "typeName")} has no input. Check the logic.`);
          if (outs.length > 1) unsupported.add(`a block with more than one output (${attr(o, "typeName")})`);
          for (const v of inVars.concat(outs)) if (special(v)) unsupported.add("edge detection or a stored value on a connection");
          const ins = inVars.map((v) => [sourceOf(kid(v, "ConnectionPointIn")), negated(v)]);
          const out = outs[0], point = out && kid(out, "ConnectionPointOut");
          const block = { kind: "block", type, ins, neg: negated(out), typeName: attr(o, "typeName"), label: [attr(o, "typeName"), attr(o, "instanceName")].filter(Boolean).join(" ") };
          blocks.push(block);
          if (point) give(attr(point, "connectionPointOutId"), block);
        } else if (kind === "DataSource") {
          const point = kid(o, "ConnectionPointOut"), name = attr(o, "identifier");
          if (special(o)) unsupported.add("edge detection or a stored value on a connection");
          if (point) give(attr(point, "connectionPointOutId"), inputOf.has(key(name)) ? { kind: "input", name: inputOf.get(key(name)), neg: negated(o) } : { kind: "variable", name, neg: negated(o) });
        } else if (kind === "DataSink") {
          if (special(o)) unsupported.add("edge detection or a stored value on a connection");
          sinks.push({ name: attr(o, "identifier"), src: sourceOf(kid(o, "ConnectionPointIn")), neg: negated(o) });
        } else if (kind === "Connector") {
          connectors.set(key(attr(o, "name")), { src: sourceOf(kid(o, "ConnectionPointIn")), neg: negated(o) });
        } else if (kind === "Continuation") {
          const point = kid(o, "ConnectionPointOut");
          if (point) give(attr(point, "connectionPointOutId"), { kind: "continuation", name: attr(o, "name"), neg: negated(o) });
        } else if (kind !== "Comment") unsupported.add(kind || "an unknown object");
      }
    }
    const written = sinks.filter((s) => outputOf.has(key(s.name)) && s.src);
    if (!written.length) continue;
    const outNames = Array.from(new Set(written.map((s) => outputOf.get(key(s.name)))));
    const sink = written[0];
    if (inputs.length > MAX_INPUTS) throw new PlanError(`This logic has ${inputs.length} inputs. The tool handles up to ${MAX_INPUTS}.`);
    // a local variable: what a sink of the same name writes, in this or another network
    const localOf = new Map(sinks.filter((s) => !outputOf.has(key(s.name)) && s.src).map((s) => [key(s.name), s]));

    // The comparisons of a position with a constant. This runs over the whole diagram before the logic is followed.
    // origin: the object a pin gets its value from, through connectors and local variables, and whether there is a
    // negation on the way; null when the way leads nowhere or back to itself.
    const origin = (id, neg = false, trail = new Set()) => {
      const o = from.get(id);
      if (!o || trail.has(id)) return null;
      const n = neg || !!o.neg, next = o.kind === "continuation" ? connectors.get(key(o.name)) : o.kind === "variable" ? localOf.get(key(o.name)) : null;
      return next ? origin(next.src, n || !!next.neg, trail.add(id)) : { id, o, neg: n };
    };
    const compared = new Set();
    for (const b of blocks.filter((x) => COMPARISONS.includes(x.type))) {
      const pins = b.ins.map(([src, neg]) => origin(src, neg));
      const position = pins.find((p) => p && p.o.kind === "input" && bytes.has(key(p.o.name))), constant = pins.find((p) => p && p.o.kind === "variable" && isConstant(p.o.name));
      // anything else, such as two inputs, the result of a gate or an input that is not a BYTE, cannot be tested
      if (pins.length !== 2 || !position || !constant) { unsupported.add(b.typeName); continue; }
      if (position.neg || constant.neg) throw new PlanError(`The block ${b.label} compares ${position.o.name} with ${constant.o.name}, with a negation in front of the block. The tool cannot read that. Put the negation on the output of the block.`);
      const value = POSITION.exec(constant.o.name);
      if (!value) throw new PlanError(`The block ${b.label} compares ${position.o.name} with ${constant.o.name}. The tool reads a comparison of a switch position with 1 (open) or 2 (closed) only.`);
      b.position = { id: position.id, o: position.o, closed: (value[1] === "2") !== (b.type === "NE") };
      compared.add(key(position.o.name));
    }
    // a position that is compared here and connected directly there would be read in two ways
    if (compared.size) for (const src of blocks.filter((x) => !COMPARISONS.includes(x.type)).flatMap((x) => x.ins.map(([s]) => s)).concat(written.map((s) => s.src))) {
      const p = origin(src);
      if (p && p.o.kind === "input" && compared.has(key(p.o.name))) throw new PlanError(`The input ${p.o.name} is compared with a constant in one place, and connected directly to a gate or an output in another place. The two do not mean the same. Compare it with a constant in every place.`);
    }

    // follows a value back to the object that makes it: through continuations to their connector, and through
    // local variables to the sink that writes them. Each chain keeps its own trail, so a connector or a variable
    // that feeds several inputs is fine; only a chain that comes back to itself is a loop.
    const resolve = (id, neg = false, trail = new Set()) => {
      const o = from.get(id);
      if (!o) throw new PlanError("A connection in the logic leads nowhere. Check the diagram in the logic editor.");
      const n = neg !== !!o.neg;
      if (o.kind === "continuation" || o.kind === "variable") {
        const mark = o.kind + ":" + key(o.name);
        const next = o.kind === "continuation" ? connectors.get(key(o.name)) : localOf.get(key(o.name));
        if (!next) {
          if (o.kind === "continuation") throw new PlanError(`The continuation ${o.name} has no connector. Check the logic.`);
          unsupported.add(isConstant(o.name) ? `a constant (${o.name})` : `a value that is not an input (${o.name})`);
          return { id, o: { kind: "input", name: o.name }, neg: n };
        }
        if (trail.has(mark)) throw new PlanError(`The logic feeds back into itself through ${o.name}. The tool can only test logic without feedback.`);
        trail.add(mark);
        return resolve(next.src, n !== !!next.neg, trail);
      }
      // a position compared with a constant is the input itself (open), or the input with a negation (closed)
      if (o.position) return { id: o.position.id, o: o.position.o, neg: n !== o.position.closed };
      return { id, o, neg: n };
    };
    // several outputs written by the same result: each is assessed with the same expected value (see plcopen.js).
    // The result is followed back through connectors and local variables, so two wires to one block, or two
    // sources of one input, count as one.
    const end = (s) => { const r = resolve(s.src); return `${r.o.kind === "input" ? "in:" + key(r.o.name) : r.id}|${r.neg !== !!s.neg}`; };
    if (!written.every((s) => end(s) === end(sink))) unsupported.add(`outputs with different logic (${outNames.join(", ")})`);
    // the expression over the variable names, and the graph for the drawing
    const graph = { in_ids: {}, blocks: {}, block_inputs: {}, out_src: "" }, depth = new Set();
    const walk = (id) => {
      const r = resolve(id), o = r.o;
      if (o.kind === "input") { graph.in_ids[r.id] = o.name; return { text: o.name, id: r.id, neg: r.neg }; }
      if (depth.has(r.id)) throw new PlanError("The logic feeds back into itself. The tool can only test logic without feedback.");
      depth.add(r.id);
      const parts = o.ins.map(([src, neg]) => { const p = walk(src); return { ...p, neg: p.neg !== neg }; });
      depth.delete(r.id);
      const word = (p) => (p.neg ? `not (${p.text})` : p.text);
      // the path to this block may negate it (a negated connector, for example): that belongs to the wire, not to the block
      const own = !!o.neg, pathNeg = r.neg !== own;
      if (o.type === "NOT") {
        if (parts.length !== 1) throw new PlanError("A NOT block in the logic needs exactly one input.");
        return { ...parts[0], neg: parts[0].neg !== !own !== pathNeg };
      }
      // a negated block output is drawn as NAND, NOR or XNOR, and its text carries the negation
      graph.blocks[r.id] = own ? NEGATED_TYPE[o.type] || o.type : o.type;
      graph.block_inputs[r.id] = parts.map((p) => [p.id, p.neg]);
      // "not" binds looser than "^": a negated operand of XOR is put in brackets
      const op = { AND: " and ", OR: " or ", XOR: " ^ " }[o.type] || ", ";
      const inner = "(" + parts.map((p) => { const w = word(p); return o.type === "XOR" && w.startsWith("not") ? `(${w})` : w; }).join(op) + ")";
      return { text: own ? `not ${inner}` : inner, id: r.id, neg: pathNeg };
    };
    const top = walk(sink.src), outNeg = top.neg !== sink.neg;
    let formula = outNeg ? `not (${top.text})` : top.text;
    // the drawing: a negation right in front of the output becomes a NOT gate; a plain input goes straight to it
    graph.out_src = top.id;
    if (outNeg) { const nid = "not:" + top.id; graph.blocks[nid] = "NOT"; graph.block_inputs[nid] = [[top.id, false]]; graph.out_src = nid; }
    inputs.forEach((n, i) => { formula = formula.replace(new RegExp(`(?<![\\w.])${escapeRe(n)}(?![\\w.])`, "g"), `\0${i}\0`); });
    inputs.forEach((n, i) => { formula = formula.split(`\0${i}\0`).join(`Input${i + 1}`); });
    return {
      format: "IEC 61131-10", program: attr(unit, "name"),
      inputs: inputs.map((n, i) => ({ name: n, ...makeSignal({ role: "control", variable: `Input${i + 1}`, address: "" }) })),
      output: { name: outNames[0], ...makeSignal({ role: "assess", variable: outputVariable(0), address: "" }) },
      outputs: outNames.map((name, i) => ({ name, ...makeSignal({ role: "assess", variable: outputVariable(i), address: "" }) })),
      formula, unsupported: Array.from(unsupported).sort(), graph,
    };
  }
  throw new PlanError(program == null ? "No function block with a connected output variable was found in this file." : `The file has no logic block named ${program} with a connected output.`);
}
const same = (a, b) => String(a).toUpperCase() === String(b).toUpperCase();
// a unit writes an output when a DataSink of its function block diagram names one of its output variables
function writesOutput(unit) {
  const params = kid(unit, "Parameters");
  const outs = new Set((params ? all(params, "OutputVars").flatMap((g) => kids(g, "Variable").map((v) => String(attr(v, "name")).toUpperCase())) : []));
  return all(unit, "BodyContent").some((body) => kindOf(body) === "FBD" && all(body, "FbdObject").some((o) => kindOf(o) === "DataSink"
    && outs.has(String(attr(o, "identifier")).toUpperCase()) && !!sourceOf(kid(o, "ConnectionPointIn"))));
}
/**
 * The names of the function blocks and programs that write an output variable: the function blocks first, then the
 * programs, each in the order of the file. A block that writes one but cannot be read is still named: reading it on
 * its own then gives its problem.
 * @param {XMLDocument} doc
 * @returns {string[]}
 */
export function blocks61131_10(doc) {
  return all(doc, "FunctionBlock").concat(all(doc, "Program")).filter(writesOutput).map((u) => attr(u, "name"));
}
