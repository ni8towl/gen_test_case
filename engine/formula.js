// The formula and its truth table.
// A formula is text such as "(Input1 and (Input2 or not Input3))". The logic variables are always named Input1..InputN.
import { PlanError } from "./errors.js";

export const MAX_INPUTS = 10;

/** @param {number} n @returns {string[]} Input1..InputN */
export const inputNames = (n) => Array.from({ length: n }, (_, i) => "Input" + (i + 1));
const INCOMPLETE = "The formula is not complete. Use Input names with and, or, not and brackets.";
const FOREIGN = "The formula can use Input names, and, or, not, ^ and brackets only.";

/**
 * @typedef {{name: string} | {op: "not", a: FormulaTree} | {op: "and"|"or"|"^", a: FormulaTree, b: FormulaTree}} FormulaTree
 */

/**
 * Reads the formula into a tree. Grammar, loosest first: or, and, not, ^, then a name or brackets.
 * @param {string} formula
 * @returns {{tree?: FormulaTree, problem?: string}}
 */
export function parseFormula(formula) {
  const text = formula.trim(), tokens = [];
  const re = /\s+|([A-Za-z_][A-Za-z0-9_]*)|([()^])|(.)/gy;
  for (let m; (m = re.exec(text));) {
    if (m[3] !== undefined) return { problem: FOREIGN };
    if (m[1] !== undefined) tokens.push(m[1]); else if (m[2] !== undefined) tokens.push(m[2]);
  }
  let i = 0;
  const fail = () => { throw new SyntaxError("formula"); };
  const isName = (t) => t !== undefined && /^[A-Za-z_]/.test(t) && !["and", "or", "not"].includes(t);
  const atom = () => {
    const t = tokens[i];
    if (t === "(") { i++; const e = or(); if (tokens[i] !== ")") fail(); i++; return e; }
    if (isName(t)) { i++; return { name: t }; }
    return fail();
  };
  const xor = () => { let e = atom(); while (tokens[i] === "^") { i++; e = { op: "^", a: e, b: atom() }; } return e; };
  const not = () => { if (tokens[i] === "not") { i++; return { op: "not", a: not() }; } return xor(); };
  const and = () => { let e = not(); while (tokens[i] === "and") { i++; e = { op: "and", a: e, b: not() }; } return e; };
  const or = () => { let e = and(); while (tokens[i] === "or") { i++; e = { op: "or", a: e, b: and() }; } return e; };
  try { const tree = or(); if (i !== tokens.length) fail(); return { tree }; } catch (e) { return { problem: INCOMPLETE }; }
}
function namesIn(tree, out = []) {
  if (tree.name) out.push(tree.name); else { namesIn(tree.a, out); if (tree.b) namesIn(tree.b, out); }
  return out;
}
/**
 * Returns null when the formula is usable for n inputs, else a message for the user.
 * @param {string} formula @param {number} n @returns {string|null}
 */
export function checkFormula(formula, n) {
  const { tree, problem } = parseFormula(formula);
  if (problem) return problem;
  const known = inputNames(n), used = namesIn(tree);
  for (const name of used) {
    if (["True", "False", "None", "if", "else", "in", "is", "lambda"].includes(name)) return FOREIGN;
    if (!known.includes(name)) return `The formula uses a name the tool does not know: ${name}. Use Input1 to Input${n}.`;
  }
  const unused = known.filter((x) => !used.includes(x));
  return unused.length ? "The formula does not use " + unused.join(", ") + "." : null;
}
function evaluate(tree, env) {
  if (tree.name) return env[tree.name];
  if (tree.op === "not") return !evaluate(tree.a, env);
  const a = evaluate(tree.a, env);
  if (tree.op === "and") return a && evaluate(tree.b, env);
  if (tree.op === "or") return a || evaluate(tree.b, env);
  return a !== evaluate(tree.b, env);
}
/**
 * Every combination of n inputs, all false first, with the result of the formula.
 * @param {string} formula @param {number} n
 * @returns {[boolean[], boolean][]} one [combination, result] for each of the 2^n rows
 */
export function truthRows(formula, n) {
  const problem = checkFormula(formula, n);
  if (problem) throw new PlanError(problem);
  const tree = parseFormula(formula).tree, names = inputNames(n);
  /** @type {[boolean[], boolean][]} */
  const rows = [];
  for (let k = 0; k < 2 ** n; k++) {
    const combo = names.map((_, i) => Boolean((k >> (n - 1 - i)) & 1)), env = {};
    names.forEach((name, i) => { env[name] = combo[i]; });
    rows.push([combo, Boolean(evaluate(tree, env))]);
  }
  return rows;
}
