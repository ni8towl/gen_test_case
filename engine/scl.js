// Reading the SCL file (the SCD file of the substation) and checking signal addresses against it.
// An address has the form Device/LogicalNode.DataObject.DataAttribute, where Device is the IED name followed
// by the logical device instance, for example AA1D1Q01Q1QB1/CSWI1.Pos.stVal.
import { all, kids, attr } from "./xml.js";

/**
 * Returns the IED names in file order and the logical node addresses used in the substation section.
 * Only elements in the namespace of the root element are read.
 * A logical node that the substation section has not mapped to an IED (iedName "None") is left out.
 * @param {XMLDocument} doc
 * @returns {{ieds: string[], nodes: Set<string>}}
 */
export function readScd(doc) {
  const ns = doc.documentElement.namespaceURI || null;
  const mine = (name) => all(doc, name).filter((e) => (e.namespaceURI || null) === ns);
  const ieds = mine("IED").map((e) => attr(e, "name")).filter(Boolean), nodes = new Set();
  for (const e of mine("LNode")) {
    const ied = attr(e, "iedName"), ld = attr(e, "ldInst"), cls = attr(e, "lnClass");
    if (ied && ied !== "None" && ld && cls) nodes.add(`${ied}${ld}/${attr(e, "prefix")}${cls}${attr(e, "lnInst")}`);
  }
  return { ieds, nodes };
}
/**
 * The device under test: the first IED whose name is part of the device part of the assess address.
 * @param {string[]} ieds @param {string} assess @returns {string|null}
 */
export function findDevice(ieds, assess) {
  const devicePart = assess.split("/")[0];
  return ieds.find((name) => devicePart.includes(name)) || null;
}
/** The addresses whose logical node is not in the set. @param {Set<string>} nodes @param {string[]} addresses */
export const missingSignals = (nodes, addresses) => addresses.filter((a) => !nodes.has(a.split(".")[0]));

// Returns the type of each logical node and the type templates, from the IED and template sections.
function readDataModel(doc) {
  const ns = doc.documentElement.namespaceURI || null, lnTypes = new Map(), kinds = new Map();
  const mine = (node, name) => all(node, name).filter((e) => (e.namespaceURI || null) === ns);
  for (const ied of mine(doc, "IED")) for (const ld of mine(ied, "LDevice")) for (const ln of kids(ld)) {
    if (ln.localName === "LN0" || ln.localName === "LN") lnTypes.set(`${attr(ied, "name")}${attr(ld, "inst")}/${attr(ln, "prefix")}${attr(ln, "lnClass")}${attr(ln, "inst")}`, attr(ln, "lnType"));
  }
  for (const [kind, childTags] of [["LNodeType", ["DO"]], ["DOType", ["SDO", "DA"]], ["DAType", ["BDA"]]]) {
    for (const t of mine(doc, kind)) kinds.set(attr(t, "id"), new Map(kids(t).filter((c) => childTags.includes(c.localName)).map((c) => [attr(c, "name"), attr(c, "type")])));
  }
  return { lnTypes, kinds };
}
/**
 * Everything the signal check needs from an SCD file, read in one go. A caller that checks signals many
 * times against the same file reads it once with this, and then calls checkSignalsIn.
 * @param {XMLDocument} doc
 * @returns {{ieds: string[], nodes: Set<string>, lnTypes: Map<string, string>, kinds: Map<string, Map<string, string>>}}
 */
export function readSignalModel(doc) {
  return { ...readScd(doc), ...readDataModel(doc) };
}
/**
 * Checks every signal on its own.
 * @param {XMLDocument|null} doc  the SCD file. null: only the checks that need no file are made.
 * @param {([string, string] | {variable: string, address: string})[]} signals
 *   each one is [name, address] or a signal of the signal model (see signals.js)
 * @returns {{name: string, address: string, ok: boolean, problem: string}[]} one for each signal, in the same order
 */
export function checkSignals(doc, signals) {
  return checkSignalsIn(doc ? readSignalModel(doc) : null, signals);
}
/**
 * The same check, against a file that was read before with readSignalModel.
 * @param {ReturnType<typeof readSignalModel>|null} read  null: only the checks that need no file are made.
 * @param {([string, string] | {variable: string, address: string})[]} signals
 * @returns {{name: string, address: string, ok: boolean, problem: string}[]} one for each signal, in the same order
 */
export function checkSignalsIn(read, signals) {
  const nodes = read ? read.nodes : null, model = read || { lnTypes: new Map(), kinds: new Map() };
  const seen = new Map(), results = [];
  for (const s of signals) {
    const [name, raw] = Array.isArray(s) ? s : [s.variable, s.address];
    const address = (raw || "").trim(), problem = signalProblem(name, address, seen, nodes, model);
    if (address && name.startsWith("Input") && !seen.has(address)) seen.set(address, name);
    results.push({ name, address, ok: problem === null, problem: problem || "" });
  }
  return results;
}
function signalProblem(name, address, seen, nodes, { lnTypes, kinds }) {
  if (!address) return "No address.";
  const cut = address.indexOf("/"), device = cut < 0 ? address : address.slice(0, cut), parts = (cut < 0 ? "" : address.slice(cut + 1)).split(".");
  if (!device || !parts.every(Boolean)) return "The address needs the form Device/LogicalNode.DataObject.";
  if (name.startsWith("Input") && seen.has(address)) return `Same address as ${seen.get(address)}.`;
  if (nodes === null) return null;
  const node = `${device}/${parts[0]}`;
  if (!nodes.has(node)) {
    return lnTypes.has(node) ? `Logical node ${parts[0]} is in the device, but not in the substation section of the SCD file.` : `Logical node ${parts[0]} is not in the SCD file.`;
  }
  let members = kinds.get(lnTypes.get(node)), parent = "logical node " + parts[0];
  for (let i = 1; i < parts.length; i++) {
    if (!members) return null;                 // the file does not describe this level: nothing to compare with
    if (!members.has(parts[i])) return `${i === 1 ? "Data object" : "Data attribute"} ${parts[i]} is not in ${parent}.`;
    parent = (i === 1 ? "data object " : "data attribute ") + parts[i]; members = kinds.get(members.get(parts[i]));
  }
  return null;
}
/**
 * The control logical nodes (CSWI) of the SCD file, by device part (IED name and logical device instance).
 * Two IEDs can give the same device part (IED AA1 with logical device D1Q01, and IED AA1D1 with Q01): each entry
 * keeps its IED and logical device, so such a device part can be seen as unclear.
 * @param {XMLDocument} doc @returns {Map<string, {prefix: string, inst: string, ied: string, ld: string}[]>}
 */
export function commandNodes(doc) {
  const ns = doc.documentElement.namespaceURI || null, out = new Map();
  const mine = (node, name) => all(node, name).filter((e) => (e.namespaceURI || null) === ns);
  for (const ied of mine(doc, "IED")) for (const ld of mine(ied, "LDevice")) for (const ln of kids(ld)) {
    if (ln.localName !== "LN" || attr(ln, "lnClass") !== "CSWI") continue;
    const key = `${attr(ied, "name")}${attr(ld, "inst")}`;
    if (!out.has(key)) out.set(key, []);
    out.get(key).push({ prefix: attr(ln, "prefix"), inst: attr(ln, "inst"), ied: attr(ied, "name"), ld: attr(ld, "inst") });
  }
  return out;
}
/**
 * The command a switchgear interlocking test most likely sends: the CSWI that controls the switch whose
 * interlocking node (CILO) gives the assessed output. It sits in the same logical device and, when the CILO has a
 * prefix, has that prefix too. Of several, the one with the instance of the CILO; else none. None either when the
 * device part names more than one logical device. Only a suggestion: the user can change it.
 * @param {Map<string, {prefix: string, inst: string, ied: string, ld: string}[]>} nodes  see commandNodes
 * @param {string} output  the address of Output1, for example AA1D1Q01Q1QB1/CILO1.EnaCls.stVal
 * @returns {string|null}  for example AA1D1Q01Q1QB1/CSWI1.Pos
 */
export function suggestCommand(nodes, output) {
  const m = /^([^/]+)\/(\w*?)CILO(\d*)\./.exec(String(output || "").trim());
  if (!m) return null;
  const [, device, prefix, inst] = m, all = nodes.get(device) || [];
  if (new Set(all.map((c) => c.ied + "\u0000" + c.ld)).size > 1) return null;
  const list = prefix ? all.filter((c) => c.prefix === prefix) : all;
  const pick = list.find((c) => c.prefix === prefix && c.inst === inst) || (list.length === 1 ? list[0] : null);
  return pick ? `${device}/${pick.prefix}CSWI${pick.inst}.Pos` : null;
}
