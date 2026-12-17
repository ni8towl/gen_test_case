// Reading the behaviour descriptions of an SCL file: the function modelling extension of the SCL language,
// written in the IEC 61850-6-100 namespace (S.E.T. writes these, for example).
//
// A BehaviorDescription belongs to a function. Each InputVar and OutputVar names a variable of the logic
// (varName) and the data it is bound to: a logical node of the function (lnodeUuid), a data object (doName)
// and a data attribute (daName). The address of that data is known once the logical node is implemented in an
// IED: then the LNode element names the IED (iedName) and the logical device (ldInst).
// The logic itself is not in the SCL file: fileReference only names it. The user loads the logic file.
import { all, kids, attr } from "./xml.js";

const STRUCTURE = new Set(["Substation", "VoltageLevel", "Bay", "ConductingEquipment", "PowerTransformer", "TransformerWinding",
  "SubEquipment", "Function", "SubFunction", "EqFunction", "EqSubFunction", "GeneralEquipment", "Line", "Process", "Application"]);

/**
 * @typedef {Object} BoundVar
 * @property {string} varName    the variable of the logic
 * @property {string} dataName   the data as the SCL file names it inside the function, for example XSWI1.Pos.stVal
 * @property {string} address    the IEC 61850 address, Device/LogicalNode.DataObject.DataAttribute, or "" when not known yet
 * @property {string} problem    why there is no address, or ""
 * @typedef {Object} Behavior
 * @property {string} name
 * @property {string} path       where it sits in the SCL file, for example S1/V1/B1/Interlocking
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
  const lnodes = new Map();
  for (const ln of all(doc, "LNode")) if (attr(ln, "uuid")) lnodes.set(attr(ln, "uuid"), ln);
  const bound = (v) => {
    const varName = attr(v, "varName"), doName = attr(v, "doName"), daName = attr(v, "daName"), ln = lnodes.get(attr(v, "lnodeUuid"));
    const dataName = attr(v, "dataName");
    if (!ln) return { varName, dataName, address: "", problem: `The logical node of ${varName} is not in the SCD file.` };
    const node = `${attr(ln, "prefix")}${attr(ln, "lnClass")}${attr(ln, "lnInst")}`, ied = attr(ln, "iedName");
    if (!ied || ied === "None" || !attr(ln, "ldInst")) {
      return { varName, dataName, address: "", problem: `Logical node ${node} is specified for the function, but not implemented in an IED yet.` };
    }
    if (!doName) return { varName, dataName, address: "", problem: `${varName} names no data object.` };
    return { varName, dataName, address: `${ied}${attr(ln, "ldInst")}/${node}.${doName}${daName ? "." + daName : ""}`, problem: "" };
  };
  return all(doc, "BehaviorDescription").map((b) => {
    const path = [];
    for (let p = b.parentNode; p && p.nodeType === 1; p = p.parentNode) if (STRUCTURE.has(p.localName) && attr(p, "name")) path.unshift(attr(p, "name"));
    return { name: attr(b, "name"), path: path.join("/"), format: attr(b, "format"), fileReference: attr(b, "fileReference"),
      inputs: kids(b, "InputVar").map(bound), outputs: kids(b, "OutputVar").map(bound) };
  });
}

/**
 * Finds the BehaviorDescription that a logic belongs to: every input of the logic and its output must be
 * variables of it. When several fit, the one with the same name as the logic is taken; when that does not
 * decide, none is taken, so no address is guessed.
 * @param {Behavior[]} behaviors
 * @param {{program: string, inputs: {name: string}[], output: {name: string}}} logic
 * @returns {{behavior: Behavior, inputs: BoundVar[], output: BoundVar} | null}  inputs in the order of the logic
 */
export function matchBehavior(behaviors, logic) {
  const fits = behaviors.filter((b) => logic.inputs.every((i) => b.inputs.some((v) => v.varName === i.name)) && b.outputs.some((v) => v.varName === logic.output.name));
  const named = fits.filter((b) => b.name === logic.program);
  const behavior = fits.length === 1 ? fits[0] : named.length === 1 ? named[0] : null;
  if (!behavior) return null;
  return { behavior, inputs: logic.inputs.map((i) => behavior.inputs.find((v) => v.varName === i.name)), output: behavior.outputs.find((v) => v.varName === logic.output.name) };
}
