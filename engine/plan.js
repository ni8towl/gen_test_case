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
//   signals    {control: Signal[], assess: Signal, command: Signal|null, assessMore?: Signal[]}, see signals.js.
//              control[i] belongs to Input(i+1). command is kept when given, also for a test type that sends no command.
//              assessMore: further outputs written by the same result (EnaOpn beside EnaCls, for example): Output2,
//              Output3, ... Each step expects the same value of them as of assess. Left out when there are none.
//              The plan holds its own copies, with the fields of the signal model only.
//   steps      in the order to run them. Each step is:
//     kind      "start"        the first step: a known state before the combinations.
//                              Switchgear: every switch open. Single point: every input false.
//                              Its expected value comes from the logic, as in every other step.
//               "combination"  one row of the truth table
//     inputs    the value of Input1..InputN in this step (true or false)
//     expected  the value the assess signal (and every signal of assessMore) must have (true or false)
//     command   switchgear only, otherwise null: what must happen to a command sent in this step.
//               It is filled in also when the plan has no command signal.
//               "executed"  the command goes through: the first step whose expected value is true
//               "blocked"   the command is refused: the first step whose expected value is false
//               "none"      no command is sent in this step
//     proves    smart reduction only, otherwise []: [input index, step index] pairs. Compared with that other step,
//               only this input differs and the result differs. Every input has one pair or more in the plan.
//               The starting step has none of its own: a pair with the starting step is listed at the other step.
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
 * @property {{control: import("./signals.js").Signal[], assess: import("./signals.js").Signal, command?: import("./signals.js").Signal|null, assessMore?: import("./signals.js").Signal[]}} signals
 *   control[i] must have the role "control" and the variable Input(i+1); assessMore[i] the role "assess" and the variable Output(i+2)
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
const ALL_FALSE = "The output is false for every combination. A switchgear test needs one combination that lets the command go through.";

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
  let table;
  if (smart) {
    rows = smartRows(text, n);
    table = truthRows(text, n);
  } else {
    table = truthRows(text, n);
    rows = table.map(([combo, result], k) => ({ combo, result, k, pairs: [] }));
    if (type === null) throw new PlanError("Unknown test type.");
  }
  // The starting step: every switch open (all true, the last row of the table) or every input false (the first row).
  // Its expected value is the value of the logic for these inputs.
  const startRow = switchgear ? table.length - 1 : 0, startValue = table[startRow][1];
  // Smart reduction of a switchgear plan: the row with every switch open is the starting step itself, with the
  // same inputs and the same expected value, so it is not repeated. A proof that names this row names step 0.
  // A proof that this row carried moves to the other row of its pair: a pair proves the same from both sides.
  if (smart && switchgear) {
    const open = rows.find((r) => r.k === startRow);
    rows = rows.filter((r) => r.k !== startRow).map((r) => ({ ...r, pairs: r.pairs.slice() }));
    for (const [i, k] of open ? open.pairs : []) {
      const other = rows.find((r) => r.k === k);
      if (other) other.pairs.push([i, startRow]);
    }
  }
  const stepOf = new Map(rows.map((r, j) => [r.k, j + 1]));
  if (smart && switchgear) stepOf.set(startRow, 0);
  /** @type {PlanStep[]} */
  const steps = [{ kind: "start", inputs: new Array(n).fill(switchgear), expected: startValue, command: null, proves: [] }];
  for (const r of rows) {
    steps.push({ kind: "combination", inputs: r.combo.slice(), expected: r.result, command: null,
      proves: r.pairs.map(([i, k]) => /** @type {[number, number]} */ ([i, stepOf.get(k)])) });
  }
  if (switchgear) {
    const results = steps.map((s) => s.expected);
    if (!results.includes(false)) throw new PlanError(ALL_TRUE);
    if (!results.includes(true)) throw new PlanError(ALL_FALSE);
    steps.forEach((s) => { s.command = "none"; });
    steps[results.indexOf(true)].command = "executed";
    steps[results.indexOf(false)].command = "blocked";
  }
  const more = (signals.assessMore || []).map((s, i) => planSignal(s, "assess", `Output${i + 2}`));
  return {
    model: PLAN_MODEL, name, device, testType: /** @type {TestType} */ (type), method: how,
    logic: makeLogic({ formula: text, inputs: n, origin, reference }),
    signals: { control: signals.control.map((s, i) => planSignal(s, "control", `Input${i + 1}`)), assess: planSignal(signals.assess, "assess"),
      command: signals.command ? planSignal(signals.command, "command") : null, ...(more.length ? { assessMore: more } : {}) },
    steps,
  };
}
