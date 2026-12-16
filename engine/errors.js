// A problem the user can fix. The message is written for the user.
export class PlanError extends Error {
  /** @param {string} message */
  constructor(message) { super(message); this.name = "PlanError"; }
}
