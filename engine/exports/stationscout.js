// Turns a neutral test plan (see ../plan.js) into the JSON test plan file that StationScout imports.
//
// The file, as this tool writes it:
//   {
//     "version": "1.2",                      the version of the file format, as text
//     "testCases": [ {                       one test case for each plan (one, or many: see exportStationScoutMany)
//       "name":   the plan name
//       "parent": the device under test (an IED name), or null
//       "autoSetControlValues": true, "autoAssess": true,
//       "assessmentLockoutTime": 1.5, "autoAssessTimeout": 1.5, "switchOperationTime": 1.5,     seconds
//       "signalGroups": [                    always these three, in this order
//         { "groupType": "CONTROL", "signalRefs": [the address of Input1..InputN] },
//         { "groupType": "ASSESS",  "signalRefs": [the address of each output: Output1, then Output2, ...] },
//         { "groupType": "COMMAND", "signalRefs": [the command address] }      empty unless it is a switchgear test with a command
//       ],
//       "testSteps": [ {                     one for each step of the plan
//         "description": "",
//         "ordered": true,                   false only for the starting step of a switchgear test
//         "expected": [
//           { "signalRef": address, "value": ... }             one for each control signal, then one for each assess signal
//           { "signalRef": address, "commandResult": ... }     last, only in a switchgear test with a command
//         ]
//       } ]
//     } ]
//   }
// Values:
//   Switchgear control signal: "POS_OFF" for an open switch (logic true), "POS_ON" for a closed switch (logic false).
//   Single point control signal: true or false. Two exceptions, kept so the file stays the same as the earlier
//   versions wrote it: the starting step carries the text "false" in place of the value false, and with the method
//   "every combination" the first combination (every input false) carries the text "false" too.
//   Assess signal: always true or false. In the starting step too it is the value the logic gives.
//   Command result: "CAR_POSITION_CHANGED" (the command goes through), "CAR_BLOCKED_BY_INTERLOCKING" (refused),
//   "CAR_NO_OPERATION" (no command in this step).
// The text has two spaces of indent, line feeds between lines, no line feed at the end, and every character
// outside ASCII written as \uXXXX.

import { PlanError } from "../errors.js";
const FORMAT_VERSION = "1.2";
const COMMAND_RESULT = { executed: "CAR_POSITION_CHANGED", blocked: "CAR_BLOCKED_BY_INTERLOCKING", none: "CAR_NO_OPERATION" };

/**
 * The file content as an object.
 * @param {import("../plan.js").TestPlan} plan
 * @returns {{version: string, testCases: Object[]}}
 */
export function toStationScout(plan) {
  const switchgear = plan.testType === "switchgear";
  const control = plan.signals.control.map((s) => s.address);
  // every output, each with the value the logic gives in the step (outputs written by one result share it)
  const assessAll = [plan.signals.assess].concat(plan.signals.assessMore || []).map((s) => s.address);
  const command = switchgear && plan.signals.command ? plan.signals.command.address : null, sendsCommand = command !== null;
  const asText = (k) => !switchgear && (k === 0 || (k === 1 && plan.method === "every combination"));
  const testSteps = plan.steps.map((step, k) => {
    /** @type {Object[]} */
    const expected = control.map((address, i) => ({ signalRef: address,
      value: switchgear ? (step.inputs[i] ? "POS_OFF" : "POS_ON") : asText(k) ? "false" : step.inputs[i] }));
    for (const address of assessAll) expected.push({ signalRef: address, value: step.expected });
    if (sendsCommand) expected.push({ signalRef: command, commandResult: COMMAND_RESULT[step.command || "none"] });
    return { description: "", ordered: !(switchgear && k === 0), expected };
  });
  return { version: FORMAT_VERSION, testCases: [{
    name: plan.name, parent: plan.device, autoSetControlValues: true, autoAssess: true,
    assessmentLockoutTime: 1.5, autoAssessTimeout: 1.5, switchOperationTime: 1.5,
    signalGroups: [{ groupType: "CONTROL", signalRefs: control }, { groupType: "ASSESS", signalRefs: assessAll },
      { groupType: "COMMAND", signalRefs: sendsCommand ? [command] : [] }],
    testSteps }] };
}
/** The file text of the object from toStationScout. @param {{version: string, testCases: Object[]}} file @returns {string} */
export function planText(file) {
  return JSON.stringify(file, null, 2).replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}
/**
 * Checks the object from toStationScout against the import format.
 * @param {any} plan @returns {string[]} the problems, empty when it is fine
 */
export function formatProblems(plan) {
  const bad = [], isText = (v) => typeof v === "string", isBool = (v) => typeof v === "boolean", isNum = (v) => typeof v === "number";
  if (!isText(plan.version)) bad.push("version is not text");
  if (!Array.isArray(plan.testCases)) return bad.concat(["testCases is missing"]);
  for (const c of plan.testCases) {
    for (const [key, test] of /** @type {[string, (v: any) => boolean][]} */ ([["name", isText], ["parent", isText], ["autoSetControlValues", isBool], ["autoAssess", isBool], ["assessmentLockoutTime", isNum],
      ["autoAssessTimeout", isNum], ["switchOperationTime", isNum], ["signalGroups", Array.isArray], ["testSteps", Array.isArray]])) {
      if (!test(c[key])) bad.push(`${key} is missing or has the wrong kind`);
    }
    for (const g of c.signalGroups || []) {
      if (!["CONTROL", "ASSESS", "COMMAND"].includes(g.groupType) || !Array.isArray(g.signalRefs) || !g.signalRefs.every(isText)) bad.push("a signal group is not valid");
    }
    for (const s of c.testSteps || []) {
      if (!isBool(s.ordered) || !Array.isArray(s.expected)) { bad.push("a test step is not valid"); continue; }
      for (const x of s.expected) {
        const hasValue = "value" in x, hasResult = "commandResult" in x;
        if (!isText(x.signalRef) || hasValue === hasResult || (hasValue && !isText(x.value) && !isBool(x.value)) || (hasResult && !isText(x.commandResult))) bad.push("an expected value is not valid");
      }
    }
  }
  return bad;
}
/**
 * The StationScout file for a neutral test plan.
 * @param {import("../plan.js").TestPlan} plan
 * @returns {{text: string, steps: number, problems: string[]}} the file text, the number of steps, and format problems (empty when fine)
 */
export function exportStationScout(plan) {
  const file = toStationScout(plan);
  return { text: planText(file), steps: file.testCases[0].testSteps.length, problems: formatProblems(file) };
}
/**
 * One file for many test plans: one test case for each, each under its own device. StationScout imports it once.
 * Two plans may not have the same name.
 * @param {import("../plan.js").TestPlan[]} plans
 * @returns {{text: string, steps: number, cases: number, problems: string[]}}
 */
export function exportStationScoutMany(plans) {
  if (!plans.length) throw new PlanError("Choose at least one function for the test plan.");
  const seen = new Set();
  for (const p of plans) { const k = p.name.toLowerCase(); if (seen.has(k)) throw new PlanError(`Two test cases are named ${p.name}. Give each its own name.`); seen.add(k); }
  const file = { version: FORMAT_VERSION, testCases: plans.flatMap((p) => toStationScout(p).testCases) };
  return { text: planText(file), steps: file.testCases.reduce((n, c) => n + c.testSteps.length, 0), cases: file.testCases.length, problems: formatProblems(file) };
}
