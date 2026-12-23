// Reading a logic diagram in PLCopen XML (the format CODESYS exports for IEC 61131-3 logic).
// The reader takes a parsed document. It does not know or care where the text came from: a file the user
// loaded, a file named by an SCL file, or content carried inside an SCL file all go through readPlc.
import { PlanError } from "./errors.js";
import { MAX_INPUTS } from "./formula.js";
import { makeSignal, outputVariable } from "./signals.js";
import { all, kids, attr, has } from "./xml.js";
import { is61131_10, read61131_10, blocks61131_10 } from "./iec61131_10.js";

export const SUPPORTED_BLOCKS = Object.freeze(["AND", "OR", "XOR"]);

function buildExpression(id, inVars, blocks, blockInputs, outNeg = new Map(), inNeg = new Map()) {
  if (inVars.has(id)) return inNeg.get(id) ? `not (${inVars.get(id)})` : inVars.get(id);
  if (blocks.has(id)) {
    const inner = buildBlock(id, inVars, blocks, blockInputs, outNeg, inNeg);
    return outNeg.get(id) ? `not ${inner}` : inner;
  }
  return `UNKNOWN(${id})`;
}
function buildBlock(id, inVars, blocks, blockInputs, outNeg, inNeg) {
  {
    const type = blocks.get(id).toUpperCase();
    const parts = (blockInputs.get(id) || []).map(([ref, neg]) => { const sub = buildExpression(ref, inVars, blocks, blockInputs, outNeg, inNeg); return neg ? `not (${sub})` : sub; });
    if (type === "AND") return "(" + parts.join(" and ") + ")";
    if (type === "OR") return "(" + parts.join(" or ") + ")";
    // "not" binds looser than "^": a negated operand of XOR is put in brackets
    if (type === "XOR") return "(" + parts.map((p) => (p.startsWith("not") ? `(${p})` : p)).join(" ^ ") + ")";
    return `${type}(` + parts.join(", ") + ")";
  }
}
const firstKid = (e, name) => (e ? kids(e, name)[0] : undefined);
const connection = (e) => firstKid(firstKid(e, "connectionPointIn"), "connection");
const firstText = (e) => { const c = e && e.firstChild; return c && (c.nodeType === 3 || c.nodeType === 4) ? c.data : ""; };
const need = (e, name) => { if (!has(e, name)) throw new Error("missing " + name); return attr(e, name); };
function parsePou(pou) {
  const inVars = new Map(), outVars = new Map(), blocks = new Map(), blockInputs = new Map(), outConnections = new Map(), outNeg = new Map(), sinkNeg = new Map(), inNeg = new Map(), special = new Set(), open = new Map();
  // edge detection or a stored value changes what the logic does in time: the tool cannot test that
  const timed = (e) => (attr(e, "edge") && attr(e, "edge") !== "none") || (attr(e, "storage") && attr(e, "storage") !== "none");
  for (const e of all(pou, "variable").concat(all(pou, "inVariable"), all(pou, "outVariable"))) if (timed(e)) special.add("edge detection or a stored value on a connection");
  for (const block of all(pou, "block")) {
    const id = need(block, "localId"); blocks.set(id, need(block, "typeName"));
    const inputs = [];
    for (const v of all(block, "variable").filter((x) => x.parentNode.localName === "inputVariables")) {
      const conn = connection(v);
      if (conn) inputs.push([need(conn, "refLocalId"), attr(v, "negated") === "true"]); else open.set(id, blocks.get(id));
    }
    blockInputs.set(id, inputs);
    // a negated output of the block (a NAND drawn as AND with a ring on its output)
    if (all(block, "variable").some((x) => x.parentNode.localName === "outputVariables" && attr(x, "negated") === "true")) outNeg.set(id, true);
  }
  for (const v of all(pou, "inVariable")) { inVars.set(need(v, "localId"), firstText(firstKid(v, "expression"))); if (attr(v, "negated") === "true") inNeg.set(attr(v, "localId"), true); }
  for (const v of all(pou, "outVariable")) {
    const id = need(v, "localId"); outVars.set(id, firstText(firstKid(v, "expression")));
    if (attr(v, "negated") === "true") sinkNeg.set(id, true);
    const conn = connection(v);
    if (conn) outConnections.set(id, need(conn, "refLocalId"));
  }
  return { inVars, outVars, blocks, blockInputs, outConnections, outNeg, sinkNeg, inNeg, special, open };
}
// The IEC 61850 address typed in the documentation field of a variable.
function address61850(variable) {
  const doc = all(variable, "documentation")[0], xhtml = doc && all(doc, "xhtml")[0], text = xhtml ? firstText(xhtml).trim() : "";
  return text.includes("/") || text.includes(".") ? text : "";
}
const under = (e, name) => { for (let p = e.parentNode; p && p.nodeType === 1; p = p.parentNode) if (p.localName === name) return p; return null; };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The blocks and connections for the drawing. A negated block output is drawn as NAND, NOR or XNOR, and a
// negated output variable as a NOT gate in front of the output.
function drawing(inVars, blocks, blockInputs, outNeg, src, sinkNegated, inNeg = new Map()) {
  const negatedType = { AND: "NAND", OR: "NOR", XOR: "XNOR" };
  const kinds = Object.fromEntries(Array.from(blocks, ([id, t]) => [id, outNeg.get(id) ? negatedType[t.toUpperCase()] || t : t]));
  // a negated input variable is a negated wire from it
  const wires = Object.fromEntries(Array.from(blockInputs, ([id, list]) => [id, list.map(([ref, neg]) => [ref, neg !== !!inNeg.get(ref)])]));
  // A block that does not lead to the output can be drawn only when all it reads is there: one that reads a part missing
  // from the file, or that is part of a loop, is left out. The blocks that lead to the output have been checked before.
  const whole = new Map(), isWhole = (id) => {
    if (inVars.has(id)) return true;
    if (!wires[id]) return false;
    if (!whole.has(id)) { whole.set(id, false); whole.set(id, wires[id].every(([ref]) => isWhole(ref))); }
    return whole.get(id);
  };
  for (const id of Object.keys(kinds)) if (!isWhole(id)) { delete kinds[id]; delete wires[id]; }
  const g = { in_ids: Object.fromEntries(inVars), blocks: kinds, block_inputs: wires, out_src: src };
  if (sinkNegated) { g.blocks["not:" + src] = "NOT"; g.block_inputs["not:" + src] = [[src, false]]; g.out_src = "not:" + src; }
  return g;
}

/**
 * @typedef {import("./signals.js").Signal & {name: string}} PlcSignal
 *   a signal of the signal model, plus `name`: the name the variable has in the logic file
 * @typedef {Object} PlcLogic
 * @property {string} program        the name of the program in the file
 * @property {PlcSignal[]} inputs    role "control", variable Input1..InputN, in the order of the file
 * @property {PlcSignal} output      role "assess", variable Output1
 * @property {string} formula        the logic over Input1..InputN
 * @property {string[]} unsupported  block types in the file that the tool cannot test
 * @property {Object} graph          the blocks and connections, for drawing
 */

/**
 * Reads a logic file: PLCopen XML, or the XML format of IEC 61131-10 (see iec61131_10.js). An address found in the documentation field of a variable gets the source "codesys".
 * @param {XMLDocument} doc
 * @returns {PlcLogic}
 */
export function readPlc(doc, program = null) {
  if (is61131_10(doc)) return read61131_10(doc, program);       // the other logic format: same result
  const pous = all(doc, "pou").filter((p) => all(p, "outVariable").length);
  const pou = program == null ? pous[0] : pous.find((p) => same(attr(p, "name"), program));
  if (!pou) throw new PlanError(program == null ? "No program with an output was found in this file." : `The file has no logic block named ${program}.`);
  return readPou(pou);
}
/**
 * The names of the logic blocks of a file: for PLCopen XML the POUs that write an output, in the order of the file;
 * for IEC 61131-10 see blocks61131_10. A file exported from a whole project holds many. Two blocks with one name
 * (case ignored) are refused, since a block is chosen by its name.
 * @param {XMLDocument} doc
 * @returns {string[]}
 */
export function logicBlocks(doc) {
  const names = is61131_10(doc) ? blocks61131_10(doc) : all(doc, "pou").filter((p) => all(p, "outVariable").length).map((p) => attr(p, "name"));
  // a block is chosen by its name, case ignored as in IEC 61131-3: two blocks of one name cannot both be reached
  const seen = new Map();
  for (const n of names) { const k = String(n).toUpperCase(); if (seen.has(k)) throw new PlanError(`The file has two logic blocks named ${seen.get(k)} and ${n}. Give each block its own name.`); seen.set(k, n); }
  return names;
}
/**
 * Every logic block of a file, each read on its own: one that cannot be read gives its problem, the others still come.
 * @param {XMLDocument} doc
 * @returns {{program: string, logic: PlcLogic|null, problem: string}[]}
 */
export function readPlcAll(doc) {
  return logicBlocks(doc).map((program) => {
    try { return { program, logic: readPlc(doc, program), problem: "" }; }
    catch (e) { if (e instanceof PlanError) return { program, logic: null, problem: e.message }; throw e; }
  });
}
const same = (a, b) => String(a).toUpperCase() === String(b).toUpperCase();
function readPou(pou) {
  const { inVars, outVars, blocks, blockInputs, outConnections, outNeg, sinkNeg, inNeg, special, open } = parsePou(pou);
  if (!outConnections.size) throw new PlanError("The output of the logic is not connected.");
  const inside = (group) => all(pou, "variable").filter((v) => { const g = under(v, group); return g && under(g, "interface"); });
  const inElems = inside("inputVars"), outElems = inside("outputVars");
  let names = inElems.map((e) => need(e, "name"));
  if (!names.length) names = Array.from(new Set(inVars.values())).sort();
  if (names.length > MAX_INPUTS) throw new PlanError(`This logic has ${names.length} inputs. The tool handles up to ${MAX_INPUTS}.`);
  const addr = new Map(inElems.map((e) => [attr(e, "name"), address61850(e)]));
  // A local value is not an output: a name the block declares as local or temporary, or one the diagram reads back.
  // A block that declares its outputs (output or in-out variables) has only those; a block that declares none writes
  // to global variables, and every value it writes that is not local counts. Names are compared trimmed, case ignored.
  const up = (t) => String(t).trim().toUpperCase();
  const locals = new Set(inside("localVars").concat(inside("tempVars")).map((e) => up(need(e, "name"))));
  const declared = new Set(outElems.concat(inside("inOutVars")).map((e) => up(need(e, "name"))));
  // a declared output read back is not local: when that reading feeds the logic it is feedback, otherwise it only shows the value
  // With nothing declared, a value written and read back into the logic is local only when the block writes another value.
  const used = new Set(Array.from(blockInputs.values()).flat().map(([ref]) => ref).concat(Array.from(outConnections.values())));
  const fedBack = new Set(Array.from(inVars).filter(([id]) => used.has(id)).map(([, n]) => up(n)));
  const plain = Array.from(outConnections.keys()).some((id) => { const n = up(outVars.get(id)); return !locals.has(n) && !fedBack.has(n); });
  const isLocal = ([id]) => { const n = up(outVars.get(id)); return declared.size ? !declared.has(n) || locals.has(n) : locals.has(n) || (plain && fedBack.has(n)); };
  const written = Array.from(outConnections).filter((w) => !isLocal(w));
  if (!written.length) throw new PlanError("The logic writes no output: every value it writes is a local value.");
  const [outId, src] = written[0], outName = String(outVars.get(outId)).trim();
  // a local value written and read back is a chain of two parts: the tool reads one part at a time
  const chained = Array.from(new Set(Array.from(outConnections).map(([id]) => String(outVars.get(id)).trim()))).filter((n) => fedBack.has(up(n)))
    .map((n) => (written.some(([id]) => up(outVars.get(id)) === up(n)) ? `feedback through an output (${n})` : `a local value read back (${n})`));
  // Several outputs written by the same result (as EnaOpn and EnaCls of one interlocking): each is assessed in
  // every step with the same expected value. Outputs written by different logic are not handled yet.
  // The outputs come in the order of the diagram, so Output1 is the first one drawn, not the first one declared.
  // The result is compared by what it reads and by its negation from end to end, as in the IEC 61131-10 reader:
  // two inVariables of one name are one input, and a negated input equals a negated output of the same input.
  const outNames = Array.from(new Set(written.map(([id]) => String(outVars.get(id)).trim())));
  const srcKey = (s, id) => inVars.has(s) ? `in:${up(inVars.get(s))}|${!!inNeg.get(s) !== !!sinkNeg.get(id)}` : `id:${s}|${!!outNeg.get(s) !== !!sinkNeg.get(id)}`;
  const oneLogic = written.every(([id, s]) => srcKey(s, id) === srcKey(src, outId));
  const extra = oneLogic ? [] : [`outputs with different logic (${outNames.join(", ")})`];
  const outSignal = (name, i) => { const el = outElems.concat(inside("inOutVars")).find((e) => up(need(e, "name")) === up(name));
    return { name, ...makeSignal({ role: "assess", variable: outputVariable(i), address: el ? address61850(el) : "", source: "codesys" }) }; };
  const unsupported = Array.from(new Set(Array.from(blocks.values()).filter((t) => !SUPPORTED_BLOCKS.includes(t.toUpperCase())).concat(Array.from(special), extra, chained))).sort();
  // the logic is followed back from the output once, so that a damaged or looped diagram is refused with its reason
  const follow = (id, trail) => {
    if (inVars.has(id) || done.has(id)) return;
    if (!blocks.has(id)) throw new PlanError("A connection in the logic leads to nothing, or to a part the tool cannot read. Check the diagram in the logic editor." + (unsupported.length ? ` It also uses parts the tool cannot test: ${unsupported.join(", ")}.` : ""));
    if (trail.has(id)) throw new PlanError(`The logic feeds back into itself through the block ${blocks.get(id)}. The tool can only test logic without feedback.`);
    for (const [ref] of blockInputs.get(id) || []) follow(ref, new Set(trail).add(id));
    done.add(id);
  };
  const done = new Set(); follow(src, new Set());
  // an empty input of a gate that leads to the output: the logic is not complete, so no plan is made from it
  for (const [id, type] of open) if (done.has(id) && SUPPORTED_BLOCKS.includes(type.toUpperCase())) { const t = `a block ${type} with an input that is not connected`; if (!unsupported.includes(t)) unsupported.push(t); }
  let formula = buildExpression(src, inVars, blocks, blockInputs, outNeg, inNeg);
  if (sinkNeg.get(outId)) formula = `not (${formula})`;
  // the logic expects the names Input1..InputN
  names.forEach((n, i) => { formula = formula.replace(new RegExp(`\\b${escapeRe(n)}\\b`, "g"), `\0${i}\0`); });
  names.forEach((n, i) => { formula = formula.split(`\0${i}\0`).join(`Input${i + 1}`); });
  return {
    program: attr(pou, "name"),
    inputs: names.map((n, i) => ({ name: n, ...makeSignal({ role: "control", variable: `Input${i + 1}`, address: addr.get(n) || "", source: "codesys" }) })),
    output: outSignal(outName, 0), outputs: outNames.map(outSignal),
    formula, unsupported,
    graph: drawing(inVars, blocks, blockInputs, outNeg, src, !!sinkNeg.get(outId) !== !!inNeg.get(src), inNeg),
  };
}
