// Reading a logic diagram in the XML exchange format of IEC 61131-10 (the format the S.E.T. Logic Editor exports).
// The result has the same shape as readPlc in plcopen.js, so every caller treats both formats alike.
// Only the function block diagram (FBD) is read, with the blocks the tool can test: AND, OR, XOR and NOT.
import { PlanError } from "./errors.js";
import { MAX_INPUTS } from "./formula.js";
import { makeSignal, OUTPUT_NAME } from "./signals.js";
import { all, kids, attr } from "./xml.js";

/** The namespace of the IEC 61131-10 XML format. A file is read by this module when its root element has it. */
export const NS_61131_10 = "www.iec.ch/public/TC65SC65BWG7TF10";
const TESTABLE = ["AND", "OR", "XOR", "NOT"];

const kid = (e, name) => (e ? kids(e, name)[0] : undefined);
const kindOf = (e) => { const t = e.getAttributeNS("http://www.w3.org/2001/XMLSchema-instance", "type") || attr(e, "xsi:type"); return t.split(":").pop(); };
const sourceOf = (point) => { const c = kid(point, "Connection"); return c ? attr(c, "refConnectionPointOutId") : ""; };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when the document is an IEC 61131-10 XML file. */
export const is61131_10 = (doc) => !!doc && !!doc.documentElement && doc.documentElement.localName === "Project" && doc.documentElement.namespaceURI === NS_61131_10;

/**
 * Reads an IEC 61131-10 XML document: the first function block or program that writes an output variable.
 * Its input variables, in the order of the file, become Input1..InputN; its output variable becomes Output1.
 * The file holds no IEC 61850 address: the addresses come from the BehaviorDescription of the SCL file (see behavior.js).
 * @param {XMLDocument} doc
 * @returns {import("./plcopen.js").PlcLogic & {format: string}}
 */
export function read61131_10(doc) {
  const units = all(doc, "FunctionBlock").concat(all(doc, "Program"));
  for (const unit of units) {
    const params = kid(unit, "Parameters");
    const names = (group) => (params ? all(params, group).flatMap((g) => kids(g, "Variable").map((v) => attr(v, "name"))) : []);
    const inputs = names("InputVars"), outputs = names("OutputVars");
    // every object of the diagram, by the id of the point it gives its value from
    const from = new Map(), sinks = [], connectors = new Map(), unsupported = new Set();
    for (const body of all(unit, "BodyContent")) {
      if (kindOf(body) !== "FBD") { unsupported.add(kindOf(body) || "a body that is not a function block diagram"); continue; }
      for (const o of all(body, "FbdObject")) {
        const kind = kindOf(o);
        if (kind === "Block") {
          const type = attr(o, "typeName").toUpperCase(), outPoint = all(o, "ConnectionPointOut")[0];
          if (!TESTABLE.includes(type)) unsupported.add(attr(o, "typeName"));
          const ins = all(o, "InputVariable").map((v) => [sourceOf(kid(v, "ConnectionPointIn")), attr(v, "negated") === "true"]);
          if (outPoint) from.set(attr(outPoint, "connectionPointOutId"), { kind: "block", type, ins });
        } else if (kind === "DataSource") {
          const point = kid(o, "ConnectionPointOut"), name = attr(o, "identifier");
          if (point) from.set(attr(point, "connectionPointOutId"), inputs.includes(name) ? { kind: "input", name } : { kind: "constant", name });
        } else if (kind === "DataSink") {
          sinks.push({ name: attr(o, "identifier"), src: sourceOf(kid(o, "ConnectionPointIn")) });
        } else if (kind === "Connector") {
          connectors.set(attr(o, "name"), sourceOf(kid(o, "ConnectionPointIn")));
        } else if (kind === "Continuation") {
          const point = kid(o, "ConnectionPointOut");
          if (point) from.set(attr(point, "connectionPointOutId"), { kind: "continuation", name: attr(o, "name") });
        } else if (kind !== "Comment") unsupported.add(kind || "an unknown object");
      }
    }
    const sink = sinks.find((s) => outputs.includes(s.name) && s.src);
    if (!sink) continue;
    if (inputs.length > MAX_INPUTS) throw new PlanError(`This logic has ${inputs.length} inputs. The tool handles up to ${MAX_INPUTS}.`);

    // follows a value back to where it is made: through continuations to their connector, and through NOT blocks
    const seen = new Set();
    const resolve = (id) => {
      const o = from.get(id);
      if (!o) throw new PlanError("A connection in the logic leads nowhere. Check the diagram in the logic editor.");
      if (o.kind !== "continuation") return { id, o };
      if (seen.has(o.name)) throw new PlanError(`The connector ${o.name} is part of a loop. The tool can only test logic without feedback.`);
      seen.add(o.name);
      return resolve(connectors.get(o.name) || "");
    };
    // the expression over the variable names, and the graph for the drawing (NOT becomes a negated connection)
    const graph = { in_ids: {}, blocks: {}, block_inputs: {}, out_src: "" }, depth = new Set();
    const walk = (id) => {
      const r = resolve(id), o = r.o;
      if (o.kind === "input") { graph.in_ids[r.id] = o.name; return { text: o.name, id: r.id, neg: false }; }
      if (o.kind === "constant") { unsupported.add("a constant (" + o.name + ")"); return { text: o.name, id: r.id, neg: false }; }
      if (depth.has(r.id)) throw new PlanError("The logic feeds back into itself. The tool can only test logic without feedback.");
      depth.add(r.id);
      const parts = o.ins.map(([src, neg]) => { const p = walk(src); return neg ? { ...p, text: `not (${p.text})`, neg: !p.neg } : p; });
      depth.delete(r.id);
      if (o.type === "NOT") {
        if (parts.length !== 1) throw new PlanError("A NOT block in the logic needs exactly one input.");
        return { text: `not (${parts[0].text})`, id: parts[0].id, neg: !parts[0].neg };
      }
      graph.blocks[r.id] = o.type;
      graph.block_inputs[r.id] = parts.map((p) => [p.id, p.neg]);
      const op = { AND: " and ", OR: " or ", XOR: " ^ " }[o.type] || ", ";
      return { text: "(" + parts.map((p) => p.text).join(op) + ")", id: r.id, neg: false };
    };
    const top = walk(sink.src);
    let formula = top.text;
    // the drawing needs a block in front of the output: a lone input or a NOT in front of it becomes a one input AND
    if (!(top.id in graph.blocks) || top.neg) { const id = "out:" + top.id; graph.blocks[id] = "AND"; graph.block_inputs[id] = [[top.id, top.neg]]; graph.out_src = id; }
    else graph.out_src = top.id;
    inputs.forEach((n, i) => { formula = formula.replace(new RegExp(`(?<![\\w.])${escapeRe(n)}(?![\\w.])`, "g"), `\0${i}\0`); });
    inputs.forEach((n, i) => { formula = formula.split(`\0${i}\0`).join(`Input${i + 1}`); });
    return {
      format: "IEC 61131-10", program: attr(unit, "name"),
      inputs: inputs.map((n, i) => ({ name: n, ...makeSignal({ role: "control", variable: `Input${i + 1}`, address: "" }) })),
      output: { name: sink.name, ...makeSignal({ role: "assess", variable: OUTPUT_NAME, address: "" }) },
      formula, unsupported: Array.from(unsupported).sort(), graph,
    };
  }
  throw new PlanError("No function block with a connected output variable was found in this file.");
}
