// Reading XML. The engine never copies or changes a document it is given.

/**
 * Turns XML text into a document.
 * @param {string} text
 * @param {(new () => DOMParser) | DOMParser} [Parser] the DOMParser to use: the class or an instance.
 *   When left out, the global DOMParser is used (a browser has one; Node needs one passed in).
 * @returns {XMLDocument}
 */
export function parse(text, Parser = globalThis.DOMParser) {
  if (!Parser) throw new Error("no DOMParser");
  let doc;
  try {
    const parser = typeof Parser === "function" ? new Parser() : Parser;
    doc = parser.parseFromString(text.replace(/^\uFEFF/, ""), "text/xml");
  } catch (e) { doc = null; }
  if (!doc || !doc.documentElement || doc.getElementsByTagName("parsererror").length) throw new Error("not XML");
  return doc;
}
/** Every element below node with this local name, in any namespace. */
export const all = (node, name) => Array.from(node.getElementsByTagNameNS("*", name));
/** The child elements of node, or only those with this local name. */
export const kids = (node, name) => Array.from(node.childNodes).filter((c) => c.nodeType === 1 && (!name || c.localName === name));
/** The attribute as text, "" when it is absent. */
export const attr = (e, name) => { const v = e.getAttribute(name); return v === null || v === undefined ? "" : v; };
export const has = (e, name) => e.hasAttribute(name);
/** True when the element carries a negation. XML allows two ways to write a true value: "true" and "1". */
export const negated = (e) => !!e && ["true", "1"].includes(attr(e, "negated").trim());
