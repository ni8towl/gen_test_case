// The signal model. One signal is one logic variable bound to one IEC 61850 address.
//
// A signal is a plain object:
//   role       "control"  the test set changes it (an input of the logic)
//              "assess"   the test set checks it (the output of the logic)
//              "command"  the test set sends a command to it
//   variable   the name of the logic variable: Input1..InputN, Output1, Send1
//   address    the IEC 61850 address, "" when there is none yet. It is kept exactly as given: the caller trims it.
//   source     where the address came from:
//              "manual"   typed or changed by the user
//              "codesys"  read from the documentation field of the variable in the logic file
//              "scl"      read from the SCL file: the InputVar or OutputVar of a BehaviorDescription
//              null       there is no address yet
//   candidate  null, or a second address for the same variable from another source: {address, source}.
//              It is kept beside the address so the user can accept it, keep the first, or edit. Nothing is overwritten silently.
// Functions never change a signal they are given. They return a new one.
import { inputNames } from "./formula.js";

export const ROLES = Object.freeze(["control", "assess", "command"]);
export const SOURCES = Object.freeze(["manual", "codesys", "scl"]);
export const OUTPUT_NAME = "Output1", COMMAND_NAME = "Send1";
/** The name of the logic variable of output i (from 0): Output1, Output2, ... @param {number} i */
export const outputVariable = (i) => `Output${i + 1}`;

/**
 * @typedef {"control"|"assess"|"command"} Role
 * @typedef {"manual"|"codesys"|"scl"} Source
 * @typedef {{address: string, source: Source}} Candidate
 * @typedef {Object} Signal
 * @property {Role} role
 * @property {string} variable
 * @property {string} address
 * @property {Source|null} source
 * @property {Candidate|null} candidate
 */

const text = (v) => (v === null || v === undefined ? "" : String(v));
function sourceOf(address, source) {
  if (!address) return null;
  if (!SOURCES.includes(source)) throw new TypeError(`Unknown address source: ${source}`);
  return source;
}
/**
 * Makes a signal. A signal with no address has no source.
 * @param {{role: Role, variable: string, address?: string, source?: Source|null, candidate?: Candidate|null}} fields
 * @returns {Signal}
 */
export function makeSignal({ role, variable, address = "", source = "manual", candidate = null }) {
  if (!ROLES.includes(role)) throw new TypeError(`Unknown signal role: ${role}`);
  if (!variable) throw new TypeError("A signal needs the name of its logic variable.");
  const a = text(address), signal = { role, variable: String(variable), address: a, source: sourceOf(a, source), candidate: null };
  return candidate ? withCandidate(signal, candidate.address, candidate.source) : signal;
}
/**
 * The same signal with another address. The default source is "manual": the user typed it.
 * @param {Signal} signal @param {string} address @param {Source} [source] @returns {Signal}
 */
export function withAddress(signal, address, source = "manual") {
  const a = text(address);
  return { ...signal, address: a, source: sourceOf(a, source), candidate: signal.candidate ? { ...signal.candidate } : null };
}
/**
 * The same signal with a second address from another source beside it. An empty address removes the candidate.
 * @param {Signal} signal @param {string} address @param {Source} source @returns {Signal}
 */
export function withCandidate(signal, address, source) {
  const a = text(address);
  return { ...signal, candidate: a ? { address: a, source: sourceOf(a, source) } : null };
}
/** True when the signal holds a candidate whose address differs from its own. @param {Signal} signal */
export const disagrees = (signal) => !!signal.candidate && signal.candidate.address !== signal.address;

/**
 * The three groups of signals of one logic, from plain addresses.
 * @param {string[]} inputs  the addresses of Input1..InputN
 * @param {string} assess    the address of the output
 * @param {string|null} [command]  the address the command goes to, or null
 * @param {Source} [source]  where all these addresses came from
 * @returns {{control: Signal[], assess: Signal, command: Signal|null}}
 */
export function signalsFromAddresses(inputs, assess, command = null, source = "manual") {
  const names = inputNames(inputs.length);
  return {
    control: inputs.map((address, i) => makeSignal({ role: "control", variable: names[i], address, source })),
    assess: makeSignal({ role: "assess", variable: OUTPUT_NAME, address: assess, source }),
    command: command ? makeSignal({ role: "command", variable: COMMAND_NAME, address: command, source }) : null,
  };
}
