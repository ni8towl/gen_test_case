// Substation Test Toolkit. The logic moved to the folder engine. No current page asks for this file.
// Only a copy of index.html that a browser saved before the move asks for it. Getting this file therefore
// means that the page on screen is out of date. The page is loaded again, once. If it is still the old copy
// and it also runs the old app.js, the Logic test cannot work: a message at the top of the page says what to do.
// (With the app.js of today the old copy works: app.js starts main.js, and reports by itself if that fails.)
var Engine = (function () {
  "use strict";
  var TEXT = "The tool was updated, and this page is an old copy that can no longer run the Logic test. Reload the page. If this message stays, press Ctrl+F5.";
  var reloading = false;
  try {
    if (!sessionStorage.getItem("logicTestReloaded")) { sessionStorage.setItem("logicTestReloaded", "1"); reloading = true; window.logicTestReloading = true; location.reload(); }
  } catch (e) { /* no session storage: go on to the check below */ }

  // The old app.js is known by its global function show. main.js sets window.logicTestStarted and has no such global.
  function check() {
    if (reloading || window.logicTestStarted || typeof window.show !== "function" || document.getElementById("staleNote")) return;
    var n = document.createElement("div");
    n.id = "staleNote"; n.setAttribute("role", "alert");
    n.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:1000;background:#7F1D1D;color:#fff;padding:12px 16px;font:600 14px/1.4 Segoe UI,Arial,sans-serif;text-align:center";
    n.textContent = TEXT;
    document.body.appendChild(n);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check); else check();

  // The old app.js calls these names. They exist so that it does not stop on a missing name. The message at the
  // top of the page is what tells the user; these functions only refuse to work.
  function PlanError(message) { var e = new Error(message); Object.setPrototypeOf(e, PlanError.prototype); return e; }
  PlanError.prototype = Object.create(Error.prototype);
  function stop() { throw new PlanError(TEXT); }
  var old = { MAX_INPUTS: 10, PlanError: PlanError };
  ["parse", "checkFormula", "truthRows", "readScd", "findDevice", "missingSignals", "checkSignals", "buildPlan", "smartRows", "planText", "formatProblems", "makePlan", "readPlc"]
    .forEach(function (name) { old[name] = stop; });
  return old;
})();
