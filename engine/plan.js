// The neutral test plan: what to test, with no words of any test set in it.
//
// A plan is a plain object:
//   name       the name of the plan
//   device     the device under test (an IED name), or null when it is not known
//   testType   "single point"  the inputs are single point signals with the values true and false
//              "switchgear"    the inputs are switch positions; true is an open switch, false is a closed switch
//   method     "every combination"  one step for each combination of the inputs
//              "smart reduction"    the few combinations in which every input is shown to change the answer on its own
//   logic      {formula, inputs, origin, reference}, see logic.js
//   signals    {control: Signal[], assess: Signal, command: Signal|null}, see signals.js.
//              control[i] belongs to Input(i+1). command is kept when given, also for a test type that sends no command.
//              The plan holds its own copies, with the fields of the signal model only.
//   steps      in the order to run them. Each step is:
//     kind      "start"        the first step: a known state before the combinations.
//                              Switchgear: every switch open, result expected true. Single point: every input false, result expected false.
//                              This expected value is fixed. It is not worked out from the formula, as in the earlier versions.
//               "combination"  one row of the truth table
//     inputs    the value of Input1..InputN in this step (true or false)
//     expected  the value the assess signal must have (true or false)
//     command   switchgear only, otherwise null: what must happen to a command sent in this step.
//               It is filled in also when the plan has no command signal.
//               "executed"  the command goes through: the first step whose expected value is true
//               "blocked"   the command is refused: the first step whose expected value is false
//               "none"      no command is sent in this step
//     proves    smart reduction only, otherwise []: [input index, step index] pairs. Compared with that other step,
//               only this input differs and the result differs.
// A plan can be written with JSON.stringify and read back with JSON.parse.
import { PlanError } from "./errors.js";
import { MAX_INPUTS, truthRows } from "./formula.js";
import { makeLogic } from "./logic.js";
import { smartRows } from "./reduction.js";
import { makeSignal } from "./signals.js";

export const TEST_TYPES = Object.freeze(["single point", "switchgear"]);
export const METHODS = Object.freeze(["every combination", "smart reduction"]);
export const PLAN_MODEL = 1;

/**
 * @typedef {"single point"|"switchgear"} TestType
 * @typedef {"every combination"|"smart reduction"} Method
 * @typedef {Object} PlanStep
 * @property {"start"|"combination"} kind
 * @property {boolean[]} inputs
 * @property {boolean} expected
 * @property {"executed"|"blocked"|"none"|null} command
 * @property {[number, number][]} proves
 * @typedef {Object} PlanSpec  what a plan is built from
 * @property {string} name
 * @property {string} formula  the logic over Input1..InputN
 * @property {{control: import("./signals.js").Signal[], assess: import("./signals.js").Signal, command?: import("./signals.js").Signal|null}} signals
 *   control[i] must have the role "control" and the variable Input(i+1)
 * @property {TestType|1|2} testType
 * @property {Method|boolean} [method]  left out: every combination
 * @property {string|null} [device]
 * @property {import("./logic.js").LogicOrigin} [origin]  left out: "drawn"
 * @property {string|null} [reference]  the file the logic was read from
 * @typedef {Object} TestPlan
 * @property {number} model  the version of this shape
 * @property {string} name
 * @property {string|null} device
 * @property {TestType} testType
 * @property {Method} method
 * @property {import("./logic.js").Logic} logic
 * @property {{control: import("./signals.js").Signal[], assess: import("./signals.js").Signal, command: import("./signals.js").Signal|null}} signals
 * @property {PlanStep[]} steps
 */

/**
 * The test type as a name. The numbers 1 (single point) and 2 (switchgear) of the earlier versions are also read.
 * @param {unknown} t @returns {TestType|null}
 */
export const testTypeName = (t) => (t === 1 || t === "single point" ? "single point" : t === 2 || t === "switchgear" ? "switchgear" : null);
/**
 * The method as a name. true and false (smart or not) are also read.
 * @param {unknown} m @returns {Method|null}
 */
export const methodName = (m) => (m === true || m === "smart reduction" ? "smart reduction" : m === false || m === undefined || m === null || m === "every combination" ? "every combination" : null);

// The plan's own copy of a signal. A signal in the wrong group is a fault of the calling code, not of the user.
function planSignal(signal, role, variable) {
  if (signal.role !== role) throw new TypeError(`The ${role} group holds a signal with the role ${signal.role}.`);
  if (variable && signal.variable !== variable) throw new TypeError(`The control signal for ${variable} is named ${signal.variable}.`);
  return makeSignal({ role, variable: signal.variable, address: signal.address, source: signal.source, candidate: signal.candidate });
}

const ALL_TRUE = "The output is true for every combination. A switchgear test needs one combination that blocks the command.";

/**
 * Builds the neutral test plan. Throws a PlanError with a message for the user when the plan cannot be made.
 * @param {PlanSpec} spec
 * @returns {TestPlan}
 */
export function buildTestPlan({ name, formula, signals, testType, method, device = null, origin = "drawn", reference = null }) {
  const n = signals.control.length, type = testTypeName(testType), how = methodName(method);
  if (n < 1 || n > MAX_INPUTS) throw new PlanError(`The tool handles 1 to ${MAX_INPUTS} inputs.`);
  if (how === null) throw new PlanError("Unknown method.");
  const text = String(formula).trim(), switchgear = type === "switchgear", smart = how === "smart reduction";
  // The checks run in the order of the earlier versions, so the user sees the same message first.
  if (smart && type === null) throw new PlanError("Unknown test type.");
  /** @type {import("./reduction.js").SmartRow[]} */
  let rows;
  if (smart) {
    rows = smartRows(text, n);
    if (switchgear) rows = rows.filter((r) => !r.combo.every(Boolean));          // equal to the starting step: not repeated
  } else {
    rows = truthRows(text, n).map(([combo, result], k) => ({ combo, result, k, pairs: [] }));
    if (type === null) throw new PlanError("Unknown test type.");
  }
  const stepOf = new Map(rows.map((r, j) => [r.k, j + 1]));
  if (smart && switchgear) stepOf.set(2 ** n - 1, 0);                             // all open is the starting step
  /** @type {PlanStep[]} */
  const steps = [{ kind: "start", inputs: new Array(n).fill(switchgear), expected: switchgear, command: null, proves: [] }];
  for (const r of rows) {
    steps.push({ kind: "combination", inputs: r.combo.slice(), expected: r.result, command: null,
      proves: r.pairs.map(([i, k]) => /** @type {[number, number]} */ ([i, stepOf.get(k)])) });
  }
  if (switchgear) {
    const results = steps.map((s) => s.expected);
    if (!results.includes(false)) throw new PlanError(ALL_TRUE);
    steps.forEach((s) => { s.command = "none"; });
    steps[results.indexOf(true)].command = "executed";
    steps[results.indexOf(false)].command = "blocked";
  }
  return {
    model: PLAN_MODEL, name, device, testType: /** @type {TestType} */ (type), method: how,
    logic: makeLogic({ formula: text, inputs: n, origin, reference }),
    signals: { control: signals.control.map((s, i) => planSignal(s, "control", `Input${i + 1}`)), assess: planSignal(signals.assess, "assess"),
      command: signals.command ? planSignal(signals.command, "command") : null },
    steps,
  };
}
