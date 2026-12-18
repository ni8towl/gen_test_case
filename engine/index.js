// Substation Test Toolkit: the engine of the Logic test.
// Turns a logic formula and a list of IEC 61850 signal addresses into a test plan.
// Plain ES modules. No library, no page code, no state kept between calls.
//
//   formula.js             the formula and its truth table
//   reduction.js           smart reduction (MC/DC)
//   xml.js                 reading XML text
//   scl.js                 the SCD file and the check of each signal address
//   plcopen.js             the logic file (PLCopen XML)
//   iec61131_10.js         the logic file in the XML format of IEC 61131-10 (S.E.T. exports it)
//   behavior.js            the BehaviorDescriptions of the SCL file: each logic variable and its address
//   signals.js             the signal model: role, logic variable, address and where the address came from
//   logic.js               where the logic came from
//   plan.js                the neutral test plan
//   exports/stationscout.js   the neutral plan as a StationScout JSON file
import { PlanError } from "./errors.js";
import { readScd, findDevice, missingSignals } from "./scl.js";
import { signalsFromAddresses } from "./signals.js";
import { buildTestPlan } from "./plan.js";
import { exportStationScout } from "./exports/stationscout.js";

export { PlanError } from "./errors.js";
export { MAX_INPUTS, checkFormula, truthRows } from "./formula.js";
export { smartRows } from "./reduction.js";
export { parse } from "./xml.js";
export { readScd, findDevice, missingSignals, checkSignals, readSignalModel, checkSignalsIn, commandNodes, suggestCommand } from "./scl.js";
export { readPlc, readPlcAll, logicBlocks, SUPPORTED_BLOCKS } from "./plcopen.js";
export { NS_61131_10, is61131_10, read61131_10, blocks61131_10 } from "./iec61131_10.js";
export { NS_6_100, readBehaviors, fittingBehaviors, matchBehavior, shapedBehaviors, bindBehavior, bindingOf, rebindBehavior, functionList } from "./behavior.js";
export { ROLES, SOURCES, makeSignal, withAddress, withCandidate, disagrees, signalsFromAddresses, outputVariable } from "./signals.js";
export { LOGIC_ORIGINS, makeLogic } from "./logic.js";
export { TEST_TYPES, METHODS, buildTestPlan } from "./plan.js";
export { toStationScout, planText, formatProblems, exportStationScout, exportStationScoutMany } from "./exports/stationscout.js";

/** @param {import("./plan.js").PlanSpec["signals"]} s */
const allSignals = (s) => s.control.concat([s.assess], s.command ? [s.command] : []);

/**
 * Builds the neutral test plan for a substation: every address must be in the SCD file, and the device under
 * test is found from the address of the assess signal. A `device` in the spec is not used.
 * @param {import("./plan.js").PlanSpec} spec @param {XMLDocument} scdDoc
 * @returns {import("./plan.js").TestPlan}
 */
export function makeTestPlan(spec, scdDoc) {
  const { ieds, nodes } = readScd(scdDoc);
  const missing = missingSignals(nodes, allSignals(spec.signals).map((s) => s.address));
  if (missing.length) throw new PlanError("Not in the SCD file: " + missing.join(", "));
  return buildTestPlan({ ...spec, device: findDevice(ieds, spec.signals.assess.address) });
}
/**
 * The short way, from plain addresses to the StationScout file. Kept in the form of the earlier versions.
 * @param {string} formula
 * @param {string[]} inputs  the addresses of Input1..InputN
 * @param {string} assess
 * @param {string|null} command
 * @param {1|2|"single point"|"switchgear"} testType
 * @param {XMLDocument} scdDoc
 * @param {string} name
 * @param {boolean} [smart]  true for smart reduction
 * @returns {{text: string, steps: number, problems: string[]}}
 */
export function makePlan(formula, inputs, assess, command, testType, scdDoc, name, smart) {
  return exportStationScout(makeTestPlan({ name, formula, signals: signalsFromAddresses(inputs, assess, command), testType, method: !!smart }, scdDoc));
}
