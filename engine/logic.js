// Where the logic came from. The readers do not know this: the caller records it.
//
//   "drawn"               made in the tool itself, in the diagram or as a typed formula
//   "plcopen file"        a PLCopen XML file the user loaded
//   "scl file reference"  a logic file that fits a BehaviorDescription of the SCL file, which names it
//   "scl inline"          logic text carried inside the SCL file itself (not produced yet)
//
// The last two exist because an SCL file can describe the behaviour of a function in two ways: it can point to
// a file outside itself, or it can hold the content. Either way the text ends up in the same PLCopen reader.
import { PlanError } from "./errors.js";
import { checkFormula } from "./formula.js";

export const LOGIC_ORIGINS = Object.freeze(["drawn", "plcopen file", "scl file reference", "scl inline"]);

/**
 * @typedef {"drawn"|"plcopen file"|"scl file reference"|"scl inline"} LogicOrigin
 * @typedef {Object} Logic
 * @property {string} formula        the logic over Input1..InputN
 * @property {number} inputs         N
 * @property {LogicOrigin} origin
 * @property {string|null} reference the file name or address the logic was read from, when there is one
 */

/**
 * Records a logic and where it came from. Throws a PlanError when the formula does not fit the number of inputs.
 * @param {{formula: string, inputs: number, origin?: LogicOrigin, reference?: string|null}} fields
 * @returns {Logic}
 */
export function makeLogic({ formula, inputs, origin = "drawn", reference = null }) {
  if (!LOGIC_ORIGINS.includes(origin)) throw new TypeError(`Unknown logic origin: ${origin}`);
  const text = String(formula).trim(), problem = checkFormula(text, inputs);
  if (problem) throw new PlanError(problem);
  return { formula: text, inputs, origin, reference: reference || null };
}
