// Smart reduction (the MC/DC method).
import { PlanError } from "./errors.js";
import { truthRows } from "./formula.js";

/**
 * @typedef {Object} SmartRow
 * @property {boolean[]} combo   the value of Input1..InputN
 * @property {boolean} result    the answer of the formula
 * @property {number} k          the row number in the full truth table
 * @property {[number, number][]} pairs  [input index, k of the other row] for the inputs this row proves
 */

/**
 * The smallest set of combinations found in which every input is shown to change the answer on its own,
 * with all other inputs held the same. The rows come in step order.
 * @param {string} formula @param {number} n @returns {SmartRow[]}
 */
export function smartRows(formula, n) {
  const rows = truthRows(formula, n), out = rows.map((r) => r[1]), N = rows.length, bit = (i) => 1 << (n - 1 - i);
  /** @type {[number, number][][]} */
  const pairs = [];
  for (let i = 0; i < n; i++) {
    /** @type {[number, number][]} */
    const list = [];
    for (let k = 0; k < N; k++) { const o = k ^ bit(i); if (k < o && out[k] !== out[o]) list.push([k, o]); }
    if (!list.length) throw new PlanError(`Input${i + 1} never changes the answer, so smart reduction cannot show it. Check the logic, or choose every combination.`);
    pairs.push(list);
  }
  /** @type {{order: number[], proof: [number, number, number][]}} */
  let best = { order: [], proof: [] };
  for (let base = N - 1; base >= 0; base--) {
    const order = [base], inSet = new Set([base]);
    /** @type {[number, number, number][]} */
    const proof = [];
    const add = (k) => { if (!inSet.has(k)) { inSet.add(k); order.push(k); } };
    const done = new Array(n).fill(false);
    for (let i = 0; i < n; i++) { const o = base ^ bit(i); if (out[o] !== out[base]) { add(o); proof.push([i, base, o]); done[i] = true; } }
    while (done.includes(false)) {
      /** @type {{cost: number, i: number, a: number, b: number} | null} */
      let pick = null;
      for (let i = 0; i < n; i++) {
        if (done[i]) continue;
        for (const [a, b] of pairs[i]) {
          const cost = (inSet.has(a) ? 0 : 1) + (inSet.has(b) ? 0 : 1);
          if (!pick || cost < pick.cost) pick = { cost, i, a, b };
          if (cost === 0) break;
        }
        if (pick && pick.cost === 0) break;
      }
      if (!pick) break;                                // cannot happen: every input left has a pair
      const first = inSet.has(pick.b) && !inSet.has(pick.a) ? pick.b : pick.a, second = first === pick.a ? pick.b : pick.a;
      add(first); add(second); proof.push([pick.i, first, second]); done[pick.i] = true;
    }
    if (!best.order.length || order.length < best.order.length) best = { order, proof };
  }
  return best.order.map((k) => ({ combo: rows[k][0], result: out[k], k,
    pairs: best.proof.filter(([, , b]) => b === k).map(([i, a]) => /** @type {[number, number]} */ ([i, a])) }));
}
