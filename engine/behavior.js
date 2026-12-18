// Reading the behaviour descriptions of an SCL file: the function modelling extension of the SCL language,
// written in the IEC 61850-6-100 namespace (S.E.T. writes these, for example).
//
// A BehaviorDescription belongs to a function. Each InputVar and OutputVar names a variable of the logic
// (varName) and the data it is bound to: a logical node of the function (lnodeUuid), a data object (doName)
// and a data attribute (daName). The address of that data is known once the logical node is implemented in an
// IED: then the LNode element names the IED (iedName) and the logical device (ldInst).
// The logic itself is not in the SCL file: fileReference only names it. The user loads the logic file.
import { all, kids, attr } from "./xml.js";

/** The namespace of the function modelling extension of the SCL language. */
export const NS_6_100 = "http://www.iec.ch/61850/2019/SCL/6-100";
const STRUCTURE = new Set(["Substation", "VoltageLevel", "Bay", "ConductingEquipment", "PowerTransformer", "TransformerWinding",
  "SubEquipment", "Function", "SubFunction", "EqFunction", "EqSubFunction", "GeneralEquipment", "Line", "Process", "Application"]);

/**
 * @typedef {Object} BoundVar
 * @property {string} varName    the variable of the logic
 * @property {string} dataName   the data as the SCL file names it inside the function, for example XSWI1.Pos.stVal
 * @property {string} address    the IEC 61850 address, Device/LogicalNode.DataObject.DataAttribute, or "" when not known yet
 * @property {string} problem    why there is no address, or ""
 * @property {boolean} [specified] true when the logical node is specified for the function but not placed in an IED yet
 * @typedef {Object} Behavior
 * @property {string} name
 * @property {string} path       where it sits in the SCL file, for example S1/V1/B1/Interlocking
 * @property {string} id         path and name, for example S1/V1/B1/Interlocking/BayInterlock; unique in the file
 *                               (a second one with the same path and name gets " (2)", and so on)
 * @property {string} format     for example "IEC 61131"
 * @property {string} fileReference
 * @property {BoundVar[]} inputs   in the order of the file
 * @property {BoundVar[]} outputs
 */

/**
 * Every BehaviorDescription of an SCL file, with the address behind each variable.
 * @param {XMLDocument} doc
 * @returns {Behavior[]}
 */
export function readBehaviors(doc) {
  const root = doc && doc.documentElement;
  if (!root || root.localName !== "SCL") return [];
  // only the elements of the SCL language and of its 6-100 extension count, not those of another vendor's Private
  const ns = root.namespaceURI || null, inSCL = (e) => (e.namespaceURI || null) === ns, in6100 = (e) => e.namespaceURI === NS_6_100;
  const lnodes = new Map();
  for (const ln of all(doc, "LNode")) if (inSCL(ln) && attr(ln, "uuid") && attr(ln, "lnClass")) lnodes.set(attr(ln, "uuid"), ln);
  const bound = (v) => {
    const varName = attr(v, "varName"), doName = attr(v, "doName"), daName = attr(v, "daName"), ln = lnodes.get(attr(v, "lnodeUuid"));
    const dataName = attr(v, "dataName");
    if (!ln) return { varName, dataName, address: "", problem: `The logical node of ${varName} is not in the SCD file.` };
    const node = `${attr(ln, "prefix")}${attr(ln, "lnClass")}${attr(ln, "lnInst")}`, ied = attr(ln, "iedName");
    if (!ied || ied === "None" || !attr(ln, "ldInst")) {
      return { varName, dataName, address: "", specified: true, problem: `Logical node ${node} is specified for the function, but not implemented in an IED yet.` };
    }
    if (!doName) return { varName, dataName, address: "", problem: `${varName} names no data object.` };
    return { varName, dataName, address: `${ied}${attr(ln, "ldInst")}/${node}.${doName}${daName ? "." + daName : ""}`, problem: "" };
  };
  const seen = new Map();
  return all(doc, "BehaviorDescription").filter(in6100).map((b) => {
    const path = [];
    for (let p = b.parentNode; p && p.nodeType === 1; p = p.parentNode) if (STRUCTURE.has(p.localName) && attr(p, "name")) path.unshift(attr(p, "name"));
    const base = path.join("/") + "/" + attr(b, "name"), count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return { name: attr(b, "name"), path: path.join("/"), id: count > 1 ? `${base} (${count})` : base, format: attr(b, "format"), fileReference: attr(b, "fileReference"),
      inputs: kids(b, "InputVar").filter(in6100).map(bound), outputs: kids(b, "OutputVar").filter(in6100).map(bound) };
  });
}

/**
 * Every BehaviorDescription a logic could belong to: each input of the logic and each of its outputs are variables of it.
 * When some of them have the same name as the logic, only those.
 * @param {Behavior[]} behaviors
 * @param {{program: string, inputs: {name: string}[], output: {name: string}}} logic
 * @returns {Behavior[]}
 */
// names of the logic are compared without regard to case, as IEC 61131-3 does
const same = (a, b) => String(a).toUpperCase() === String(b).toUpperCase();
// the outputs of a logic: several when one result writes several outputs (see plcopen.js), else the one
const outputsOf = (logic) => (logic.outputs && logic.outputs.length ? logic.outputs : [logic.output]);
export function fittingBehaviors(behaviors, logic) {
  const outs = outputsOf(logic);
  const fits = behaviors.filter((b) => logic.inputs.every((i) => b.inputs.some((v) => same(v.varName, i.name))) && outs.every((o) => b.outputs.some((v) => same(v.varName, o.name))));
  const named = fits.filter((b) => same(b.name, logic.program));
  return named.length ? named : fits;
}
/**
 * The BehaviorDescriptions that a logic drawn or typed by the user (with no logic file) can use: those with an output
 * and the given number of inputs. With n = 0, every one with an output. The inputs are taken in their order in the SCL
 * file. A drawn logic has one result: when there are several outputs, each is assessed with that result.
 * @param {Behavior[]} behaviors
 * @param {number} n
 * @returns {Behavior[]}
 */
export function shapedBehaviors(behaviors, n) {
  return behaviors.filter((b) => b.outputs.length >= 1 && b.inputs.length > 0 && b.inputs.length <= 10 && (!n || b.inputs.length === n));
}
/**
 * Binds a logic with no logic file to a BehaviorDescription: the chosen one, else the only one of its shape (see
 * shapedBehaviors). Input i of the logic is the i-th InputVar. Returns null when several fit and none of them is
 * chosen. Used only for a first binding: once bound, the variable names decide (see rebindBehavior).
 * @param {Behavior[]} behaviors
 * @param {number} n  the number of inputs, or 0 when the logic is not drawn yet
 * @param {string|null} [path]  the id of the chosen one
 * @returns {{behavior: Behavior, inputs: BoundVar[], output: BoundVar}|null}
 */
export function bindBehavior(behaviors, n, path = null) {
  if (path && !shapedBehaviors(behaviors, n).some((b) => b.id === path)) path = null; // a choice from another file is no choice here
  const fits = shapedBehaviors(behaviors, n), chosen = path ? fits.filter((b) => b.id === path) : [];
  const behavior = chosen.length === 1 ? chosen[0] : fits.length === 1 ? fits[0] : null;
  return behavior ? { behavior, inputs: behavior.inputs.slice(), output: behavior.outputs[0], outputs: behavior.outputs.slice() } : null;
}
/**
 * Finds the BehaviorDescription that a logic belongs to: the one that fits (see fittingBehaviors). When several
 * fit (the same interlocking in several bays, for example), none is taken, so no address is guessed: the caller lists the fits with fittingBehaviors and the user chooses one by
 * its path.
 * @param {Behavior[]} behaviors
 * @param {{program: string, inputs: {name: string}[], output: {name: string}}} logic
 * @param {string|null} [path]  the id of the BehaviorDescription the user chose, when several fit
 * @returns {{behavior: Behavior, inputs: BoundVar[], output: BoundVar} | null}  inputs in the order of the logic
 */
export function matchBehavior(behaviors, logic, path = null) {
  const fits = fittingBehaviors(behaviors, logic);
  const chosen = path ? fits.filter((b) => b.id === path) : [];
  const behavior = chosen.length === 1 ? chosen[0] : fits.length === 1 ? fits[0] : null;
  if (!behavior) return null;
  const outputs = outputsOf(logic).map((o) => behavior.outputs.find((v) => same(v.varName, o.name)));
  return { behavior, inputs: logic.inputs.map((i) => behavior.inputs.find((v) => same(v.varName, i.name))), output: outputs[0], outputs };
}

/**
 * What a binding remembers: the BehaviorDescription and, for each input and output of the logic, the name of its variable.
 * out is the first output, outs every output.
 * @param {{behavior: Behavior, inputs: BoundVar[], output: BoundVar, outputs?: BoundVar[]}} m
 */
export const bindingOf = (m) => ({ key: m.behavior.id, ins: m.inputs.map((v) => v.varName), out: m.output.varName, outs: (m.outputs || [m.output]).map((v) => v.varName) });
/**
 * Binds again after the logic changed, by the variable names the binding remembers, never by position.
 * gone: the BehaviorDescription or one of its variables is not in this SCL file (the binding ends).
 * need: the number of inputs the BehaviorDescription has, when the logic has another number (the binding waits).
 * @param {Behavior[]} behaviors
 * @param {{key: string, ins: string[], out: string}} bind
 * @param {number} n  the number of inputs of the logic now
 * @returns {{m: {behavior: Behavior, inputs: BoundVar[], output: BoundVar}|null, gone: boolean, need: number, name: string}}
 */
export function rebindBehavior(behaviors, bind, n) {
  const b = behaviors.find((x) => x.id === bind.key);
  const ins = b ? bind.ins.map((name) => b.inputs.find((v) => same(v.varName, name))) : [];
  const outs = b ? (bind.outs && bind.outs.length ? bind.outs : [bind.out]).map((name) => b.outputs.find((v) => same(v.varName, name))) : [];
  if (!b || !outs.length || outs.some((v) => !v) || ins.some((v) => !v)) return { m: null, gone: true, need: 0, name: "" };
  if (n !== ins.length) return { m: null, gone: false, need: ins.length, name: b.name };
  return { m: { behavior: b, inputs: ins, output: outs[0], outputs: outs }, gone: false, need: 0, name: b.name };
}
